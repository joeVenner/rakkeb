/**
 * Production auth chain: relay session (minted after Apple sign-in) -> per-account rate limit -> Pro
 * subscription -> live-time cap. Every step fails closed.
 */
import type { AccountRecord, AccountStore } from "./accounts";
import { appAccountTokenFor } from "./accounts";
import type { StoreLookup, StoreSubscription, SubscriptionSource } from "./appStore";
import { bearerToken, sessionId } from "./dev";
import { planFor } from "./plans";
import { verifySession } from "./session";
import type {
  AuthResult,
  Authenticator,
  Denial,
  Entitlement,
  EntitlementChecker,
  Principal,
  UsageMeter,
  UsageStatus,
  VerifyResult,
} from "./types";

/** An active subscription is re-read from Apple at least this often, which also catches a missed refund. */
export const RECHECK_MS = 24 * 3600 * 1000;
/** A lapsed plan, or one Apple could not be asked about, is asked about again after this long. */
export const RETRY_MS = 5 * 60 * 1000;

/** When to ask Apple next: by expiry or a day for an active plan, soon for a lapsed one (it may renew). */
function nextCheckFor(sub: StoreSubscription, now: number): number {
  return sub.isActive && sub.expiresAt > now ? Math.min(sub.expiresAt, now + RECHECK_MS) : now + RETRY_MS;
}

const noEntitlement: VerifyResult<never> = { ok: false, denial: { reason: "no_entitlement" } };

export type LinkOutcome =
  | { readonly ok: true; readonly entitlement: Entitlement | null }
  | { readonly ok: false; readonly reason: "not_found" | "unavailable" | "not_configured" | "other_account" };

/**
 * Live time a sandbox plan allows, in total. Sandbox purchases are free (App Review, TestFlight, sandbox testers)
 * and renew every few minutes, so they get one small lifetime allowance instead of a cap per billing period.
 */
export const SANDBOX_CAP_SECONDS = 30 * 60;
/** The usage bucket every sandbox plan of an account shares. */
export const SANDBOX_PERIOD = 0;

/** The entitlement a stored account gives at `nowMs`, or null. */
function entitlementOf(account: AccountRecord, nowMs: number): Entitlement | null {
  const { productId, entitlementUntil, periodStart, environment } = account;
  if (productId === null || entitlementUntil === null || periodStart === null || entitlementUntil <= nowMs) return null;
  const plan = planFor(productId);
  if (plan === null) return null;
  if (environment === "Sandbox") {
    return { productId, expiresAt: entitlementUntil, periodStart: SANDBOX_PERIOD, capSeconds: Math.min(plan.capSeconds, SANDBOX_CAP_SECONDS) };
  }
  return environment === "Production" ? { productId, expiresAt: entitlementUntil, periodStart, capSeconds: plan.capSeconds } : null;
}

/**
 * Links App Store subscriptions to accounts and answers whether an account has Pro now.
 */
export class SubscriptionService implements EntitlementChecker {
  readonly #accounts: AccountStore;
  readonly #store: SubscriptionSource;
  readonly #tokenSecret: string;
  readonly #now: () => number;

  /** `tokenSecret` is ACCOUNT_TOKEN_SECRET, which derives each account's `appAccountToken`. */
  constructor(accounts: AccountStore, store: SubscriptionSource, tokenSecret: string, now: () => number = Date.now) {
    this.#accounts = accounts;
    this.#store = store;
    this.#tokenSecret = tokenSecret;
    this.#now = now;
  }

  /**
   * Links the subscription a purchase belongs to (the phone sends the transaction id after buying or restoring).
   * Refused when the purchase was made for another account or is already linked to one.
   */
  async link(userId: string, transactionId: string): Promise<LinkOutcome> {
    const now = this.#now();
    await this.#accounts.ensureUser(userId, now);
    const lookup = await this.#store.lookup(transactionId);
    if (!lookup.ok) return lookup;
    const owned = await this.#ownedBy(userId, lookup.subscription);
    if (!owned) return { ok: false, reason: "other_account" };
    if ((await this.#accounts.link(userId, lookup.subscription, nextCheckFor(lookup.subscription, now))) === "taken") {
      return { ok: false, reason: "other_account" };
    }
    const account = await this.#accounts.read(userId);
    return { ok: true, entitlement: account === null ? null : entitlementOf(account, now) };
  }

  async check(userId: string): Promise<VerifyResult<Entitlement>> {
    const now = this.#now();
    const account = await this.#accounts.read(userId);
    if (account === null || account.originalTransactionId === null) return noEntitlement;
    const cached = entitlementOf(account, now);
    if (now < (account.nextCheckAt ?? 0)) return cached === null ? noEntitlement : { ok: true, value: cached };
    const refreshed = await this.#refresh(userId, account.originalTransactionId, now);
    if (refreshed === "unavailable") return cached === null ? noEntitlement : { ok: true, value: cached };
    const latest = await this.#accounts.read(userId);
    const value = latest === null ? null : entitlementOf(latest, now);
    return value === null ? noEntitlement : { ok: true, value };
  }

  /** The current entitlement without asking Apple, for showing the plan and hours left. */
  async current(userId: string): Promise<Entitlement | null> {
    const account = await this.#accounts.read(userId);
    return account === null ? null : entitlementOf(account, this.#now());
  }

  async #refresh(userId: string, originalTransactionId: string, now: number): Promise<"done" | "unavailable"> {
    const lookup: StoreLookup = await this.#store.lookup(originalTransactionId);
    if (!lookup.ok) {
      // Apple no longer knows it: treat it as gone. Apple down or our key refused: keep what we had.
      if (lookup.reason === "not_found") {
        await this.#accounts.expire(userId, now + RETRY_MS);
        return "done";
      }
      await this.#accounts.deferCheck(userId, now + RETRY_MS);
      return "unavailable";
    }
    if (!(await this.#ownedBy(userId, lookup.subscription))) {
      await this.#accounts.expire(userId, now + RETRY_MS);
      return "done";
    }
    await this.#accounts.link(userId, lookup.subscription, nextCheckFor(lookup.subscription, now));
    return "done";
  }

  async #ownedBy(userId: string, sub: StoreSubscription): Promise<boolean> {
    return sub.appAccountToken !== null && sub.appAccountToken === (await appAccountTokenFor(this.#tokenSecret, userId));
  }
}

/** Meters live time in D1 against the plan's cap for the billing period. */
export class D1UsageMeter implements UsageMeter {
  readonly #accounts: AccountStore;

  constructor(accounts: AccountStore) {
    this.#accounts = accounts;
  }

  async charge(principal: Principal, entitlement: Entitlement, nowMs: number): Promise<VerifyResult<UsageStatus>> {
    const { capSeconds, periodStart } = entitlement;
    const usedSeconds = await this.#accounts.charge(principal.userId, periodStart, capSeconds, nowMs);
    if (usedSeconds === null) {
      const used = await this.#accounts.usedSeconds(principal.userId, periodStart);
      return { ok: false, denial: { reason: "quota_exceeded", usedSeconds: used, capSeconds } };
    }
    return { ok: true, value: { usedSeconds, capSeconds } };
  }
}

export interface ProductionAuthConfig {
  readonly sessionSecret: string | undefined;
  readonly limiter: RateLimit | undefined;
  /** Null when D1 or the App Store key is missing: everyone is refused. */
  readonly entitlements: EntitlementChecker | null;
  readonly usage: UsageMeter | null;
  readonly now?: () => number;
}

export class ProductionAuthenticator implements Authenticator {
  readonly #config: ProductionAuthConfig;

  constructor(config: ProductionAuthConfig) {
    this.#config = config;
  }

  async authenticate(request: Request): Promise<AuthResult> {
    const { sessionSecret, limiter, entitlements, usage, now = Date.now } = this.#config;
    const fail = (denial: Denial): AuthResult => ({ ok: false, denial });
    if (limiter === undefined || entitlements === null || usage === null) return fail({ reason: "not_configured" });
    const token = bearerToken(request);
    if (token === null) return fail({ reason: "missing_token" });
    const session = await verifySession(sessionSecret, "production", token, now());
    if (!session.ok) return fail(session.denial);
    const userId = session.value.sub;
    if (!(await limiter.limit({ key: userId })).success) return fail({ reason: "rate_limited" });
    const entitlement = await entitlements.check(userId);
    if (!entitlement.ok) return fail(entitlement.denial);
    const principal: Principal = { userId, mode: "production", sessionId: sessionId(request) };
    const charged = await usage.charge(principal, entitlement.value, now());
    if (!charged.ok) return fail(charged.denial);
    return { ok: true, principal };
  }
}

/**
 * Verifies a production relay session without asking for a subscription: for the routes a signed-in person
 * uses before buying (linking a purchase, reading their plan).
 */
export async function requireProductionSession(
  request: Request,
  sessionSecret: string | undefined,
  limiter: RateLimit | undefined,
  nowMs: number,
): Promise<VerifyResult<string>> {
  if (limiter === undefined) return { ok: false, denial: { reason: "not_configured" } };
  const token = bearerToken(request);
  if (token === null) return { ok: false, denial: { reason: "missing_token" } };
  const session = await verifySession(sessionSecret, "production", token, nowMs);
  if (!session.ok) return { ok: false, denial: session.denial };
  if (!(await limiter.limit({ key: session.value.sub })).success) return { ok: false, denial: { reason: "rate_limited" } };
  return { ok: true, value: session.value.sub };
}
