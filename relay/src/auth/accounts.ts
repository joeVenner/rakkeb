/**
 * Pro accounts in D1 (schema/d1.sql): who subscribed, until when, and how much live time they used.
 * Holds no session content: no audio, images, questions or answers. Only ids, times and counters.
 */
import type { StoreEnvironment, StoreSubscription } from "./appStore";
import { IDLE_GAP_CAP_SECONDS } from "./types";

/** Charged for the first request of a billing period, which has no previous request to measure from. */
export const FIRST_REQUEST_SECONDS = 15;
/** ACCOUNT_TOKEN_SECRET must be at least this long (`openssl rand -base64 32`). */
export const MIN_ACCOUNT_TOKEN_SECRET_CHARS = 32;

export interface AccountRecord {
  readonly userId: string;
  readonly originalTransactionId: string | null;
  readonly productId: string | null;
  readonly environment: StoreEnvironment | null;
  readonly periodStart: number | null;
  readonly entitlementUntil: number | null;
  /** Ask Apple about this account's subscription again from here, unix ms. */
  readonly nextCheckAt: number | null;
}

export type LinkResult = "linked" | "taken";

/**
 * The UUID the app sets as StoreKit's `appAccountToken` for this Apple account. Every renewal carries it back,
 * so a subscription can only unlock the account that bought it. Derived, not stored: the same account gets the
 * same token on every phone. An HMAC under ACCOUNT_TOKEN_SECRET, so the token cannot be computed from an Apple
 * account id and does not link that id to App Store receipts. Never rotate the secret: every linked plan would
 * stop matching its account.
 */
export async function appAccountTokenFor(secret: string, userId: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`rakkeb.appAccountToken.v1:${userId}`)));
  const hex = Array.from(mac.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  // UUID layout with the version-4 and RFC 4122 variant bits set, which StoreKit's UUID type accepts.
  const variant = ((parseInt(hex[16] ?? "0", 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

interface AccountRow {
  user_id: string;
  original_tx_id: string | null;
  product_id: string | null;
  environment: string | null;
  period_start: number | null;
  entitlement_until: number | null;
  next_check_at: number | null;
}

export class AccountStore {
  readonly #db: D1Database;

  constructor(db: D1Database) {
    this.#db = db;
  }

  /** Records that this Apple account signed in to Pro (first time only). */
  async ensureUser(userId: string, nowMs: number): Promise<void> {
    await this.#db.prepare("INSERT INTO users (user_id, created_at) VALUES (?1, ?2) ON CONFLICT(user_id) DO NOTHING").bind(userId, nowMs).run();
  }

  async read(userId: string): Promise<AccountRecord | null> {
    const row = await this.#db
      .prepare("SELECT user_id, original_tx_id, product_id, environment, period_start, entitlement_until, next_check_at FROM users WHERE user_id = ?1")
      .bind(userId)
      .first<AccountRow>();
    if (row === null) return null;
    return {
      userId: row.user_id,
      originalTransactionId: row.original_tx_id,
      productId: row.product_id,
      environment: row.environment === "Production" || row.environment === "Sandbox" ? row.environment : null,
      periodStart: row.period_start,
      entitlementUntil: row.entitlement_until,
      nextCheckAt: row.next_check_at,
    };
  }

  /**
   * Saves what Apple reported for this account's subscription. Refused ("taken") when the subscription is
   * already linked to another account, so one purchase never unlocks two.
   */
  async link(userId: string, sub: StoreSubscription, nextCheckAt: number): Promise<LinkResult> {
    const result = await this.#db
      .prepare(
        `UPDATE users SET original_tx_id = ?2, product_id = ?3, environment = ?4, period_start = ?5,
           entitlement_until = ?6, next_check_at = ?7
         WHERE user_id = ?1
           AND NOT EXISTS (SELECT 1 FROM users WHERE original_tx_id = ?2 AND user_id <> ?1)`,
      )
      .bind(userId, sub.originalTransactionId, sub.productId, sub.environment, sub.periodStart, sub.isActive ? sub.expiresAt : 0, nextCheckAt)
      .run();
    return result.meta.changes === 1 ? "linked" : "taken";
  }

  /** Ends access now (Apple no longer reports the subscription for this account). */
  async expire(userId: string, nextCheckAt: number): Promise<void> {
    await this.#db.prepare("UPDATE users SET entitlement_until = 0, next_check_at = ?2 WHERE user_id = ?1").bind(userId, nextCheckAt).run();
  }

  /** Puts off the next App Store check (Apple did not answer), keeping what is stored. */
  async deferCheck(userId: string, nextCheckAt: number): Promise<void> {
    await this.#db.prepare("UPDATE users SET next_check_at = ?2 WHERE user_id = ?1").bind(userId, nextCheckAt).run();
  }

  /** Whole seconds used in this billing period. */
  async usedSeconds(userId: string, periodStart: number): Promise<number> {
    const row = await this.#db
      .prepare("SELECT used_ms FROM usage_periods WHERE user_id = ?1 AND period_start = ?2")
      .bind(userId, periodStart)
      .first<{ used_ms: number }>();
    return Math.floor((row?.used_ms ?? 0) / 1000);
  }

  /**
   * Adds the time since this account's previous request, at most IDLE_GAP_CAP_SECONDS, so a call left open
   * while the person works does not burn the allowance. Counted in milliseconds, so closely spaced requests add
   * up instead of rounding to nothing. One statement checks the cap and charges, so parallel requests neither
   * count the same gap twice nor slip past the cap together.
   * @returns the new total in whole seconds, or null when the cap was already reached (nothing charged)
   */
  async charge(userId: string, periodStart: number, capSeconds: number, nowMs: number): Promise<number | null> {
    const row = await this.#db
      .prepare(
        `INSERT INTO usage_periods (user_id, period_start, used_ms, last_seen_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(user_id, period_start) DO UPDATE SET
           used_ms = used_ms + MIN(MAX(excluded.last_seen_at - last_seen_at, 0), ?5),
           last_seen_at = MAX(last_seen_at, excluded.last_seen_at)
         WHERE usage_periods.used_ms < ?6
         RETURNING used_ms`,
      )
      .bind(userId, periodStart, FIRST_REQUEST_SECONDS * 1000, nowMs, IDLE_GAP_CAP_SECONDS * 1000, capSeconds * 1000)
      .first<{ used_ms: number }>();
    return row === null ? null : Math.floor(row.used_ms / 1000);
  }
}
