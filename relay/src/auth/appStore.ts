/**
 * App Store Server API client: reads a subscription's current state straight from Apple.
 *
 * The relay never takes the phone's word for a purchase. The phone sends a transaction id; the relay asks Apple
 * (`GET /inApps/v1/subscriptions/{transactionId}`) over TLS to Apple's own hosts, so the signed transaction it
 * gets back is trusted by transport, and the relay only decodes its payload. Purchases made by App Review and
 * TestFlight live in the sandbox, so a transaction production does not know is looked up there too.
 */
import { base64UrlJson, base64UrlToBytes, bytesToBase64Url } from "./encoding";

export const PRODUCTION_API = "https://api.storekit.itunes.apple.com";
export const SANDBOX_API = "https://api.storekit-sandbox.itunes.apple.com";

const FETCH_TIMEOUT_MS = 5000;
/** Apple accepts API tokens for up to an hour; a short life limits a leaked one. */
const API_TOKEN_TTL_SECONDS = 20 * 60;
/** Reused while it has this long left. */
const API_TOKEN_REUSE_SECONDS = 10 * 60;

/** Apple's subscription status codes (`lastTransactions[].status`). */
const STATUS_ACTIVE = 1;
const STATUS_GRACE_PERIOD = 4;

export interface AppStoreConfig {
  readonly issuerId: string;
  readonly keyId: string;
  /** The In-App Purchase key (.p8, PKCS #8 PEM) from App Store Connect. */
  readonly privateKeyPem: string;
  readonly bundleId: string;
  /** Look up transactions the production API does not know in the sandbox (App Review, TestFlight). */
  readonly allowSandbox: boolean;
}

export type StoreEnvironment = "Production" | "Sandbox";

/** One subscription as Apple reports it now. */
export interface StoreSubscription {
  readonly originalTransactionId: string;
  readonly productId: string;
  readonly environment: StoreEnvironment;
  /** The UUID the app set at purchase (lowercase); null when the purchase carried none. */
  readonly appAccountToken: string | null;
  /** Start of the billing period the latest transaction pays for, unix ms. */
  readonly periodStart: number;
  /** Access ends here, unix ms: the period's expiry, or the end of a billing grace period. */
  readonly expiresAt: number;
  /** Apple says the plan gives access now (active or in grace) and it was not refunded. */
  readonly isActive: boolean;
}

export type StoreLookup =
  | { readonly ok: true; readonly subscription: StoreSubscription }
  | { readonly ok: false; readonly reason: "not_found" | "unavailable" | "not_configured" };

export interface SubscriptionSource {
  /** The subscription a transaction belongs to, as Apple reports it now. */
  lookup(transactionId: string): Promise<StoreLookup>;
}

/** App Store transaction ids are decimal strings. */
export function isTransactionId(value: string): boolean {
  return /^[0-9]{1,32}$/.test(value);
}

/** Reads the payload of a JWS Apple returned over TLS (see the module note on why it is not re-verified). */
function jwsPayload(jws: unknown): Record<string, unknown> | null {
  if (typeof jws !== "string" || jws.length > 16_384) return null;
  const parts = jws.split(".");
  return parts.length === 3 ? base64UrlJson(parts[1] ?? "") : null;
}

const asString = (v: unknown): string | null => (typeof v === "string" && v.length > 0 && v.length <= 256 ? v : null);
const asMillis = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

/**
 * Picks this app's subscription with the latest expiry from a `subscriptions` response; null when there is
 * none. Exported for tests.
 */
export function parseStatusResponse(body: unknown, bundleId: string): StoreSubscription | null {
  if (typeof body !== "object" || body === null) return null;
  const { bundleId: responseBundle, data } = body as { bundleId?: unknown; data?: unknown };
  if (responseBundle !== bundleId || !Array.isArray(data)) return null;
  let best: StoreSubscription | null = null;
  for (const group of data.slice(0, 8)) {
    const last = (group as { lastTransactions?: unknown } | null)?.lastTransactions;
    if (!Array.isArray(last)) continue;
    for (const item of last.slice(0, 8)) {
      const found = parseLastTransaction(item, bundleId);
      // an active plan beats an expired one, whatever their dates; then the later expiry wins
      if (found !== null && (best === null || rank(found) > rank(best))) best = found;
    }
  }
  return best;
}

const rank = (sub: StoreSubscription): number => (sub.isActive ? 1e15 : 0) + sub.expiresAt;

function parseLastTransaction(item: unknown, bundleId: string): StoreSubscription | null {
  if (typeof item !== "object" || item === null) return null;
  const { status, signedTransactionInfo, signedRenewalInfo } = item as Record<string, unknown>;
  const tx = jwsPayload(signedTransactionInfo);
  if (tx === null || tx.bundleId !== bundleId) return null;
  const originalTransactionId = asString(tx.originalTransactionId);
  const productId = asString(tx.productId);
  const periodStart = asMillis(tx.purchaseDate);
  const expiresDate = asMillis(tx.expiresDate);
  const environment = tx.environment === "Production" || tx.environment === "Sandbox" ? tx.environment : null;
  if (originalTransactionId === null || productId === null || periodStart === null || expiresDate === null || environment === null) {
    return null;
  }
  const token = asString(tx.appAccountToken);
  let expiresAt = expiresDate;
  if (status === STATUS_GRACE_PERIOD) {
    const grace = asMillis(jwsPayload(signedRenewalInfo)?.gracePeriodExpiresDate);
    if (grace !== null) expiresAt = Math.max(expiresAt, grace);
  }
  const isRefunded = tx.revocationDate !== undefined && tx.revocationDate !== null;
  return {
    originalTransactionId,
    productId,
    environment,
    appAccountToken: token === null ? null : token.toLowerCase(),
    periodStart,
    expiresAt,
    isActive: (status === STATUS_ACTIVE || status === STATUS_GRACE_PERIOD) && !isRefunded,
  };
}

/** PKCS #8 PEM to DER bytes; null when it is not one. */
function pemToDer(pem: string): Uint8Array | null {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  return base64UrlToBytes(body.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
}

const jsonPart = (value: object): string => bytesToBase64Url(new TextEncoder().encode(JSON.stringify(value)));

/**
 * Signs an App Store Server API token (ES256). WebCrypto's ECDSA output is already the raw r‖s form JWS uses.
 * @throws Error when the key cannot be imported (a misconfigured secret)
 */
export async function signApiToken(config: AppStoreConfig, nowMs: number): Promise<string> {
  const der = pemToDer(config.privateKeyPem);
  if (der === null) throw new Error("app store key is not PEM");
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const iat = Math.floor(nowMs / 1000);
  const header = jsonPart({ alg: "ES256", kid: config.keyId, typ: "JWT" });
  const payload = jsonPart({ iss: config.issuerId, iat, exp: iat + API_TOKEN_TTL_SECONDS, aud: "appstoreconnect-v1", bid: config.bundleId });
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

export class AppStoreServerApi implements SubscriptionSource {
  readonly #config: AppStoreConfig;
  readonly #now: () => number;
  #token: { value: string; issuedAt: number } | null = null;

  constructor(config: AppStoreConfig, now: () => number = Date.now) {
    this.#config = config;
    this.#now = now;
  }

  async lookup(transactionId: string): Promise<StoreLookup> {
    if (!isTransactionId(transactionId)) return { ok: false, reason: "not_found" };
    let token: string;
    try {
      token = await this.#apiToken();
    } catch (err) {
      console.warn("app store token failed", err instanceof Error ? err.message : typeof err);
      return { ok: false, reason: "not_configured" };
    }
    const hosts: readonly (readonly [string, StoreEnvironment])[] = this.#config.allowSandbox
      ? [[PRODUCTION_API, "Production"], [SANDBOX_API, "Sandbox"]]
      : [[PRODUCTION_API, "Production"]];
    for (const [host, environment] of hosts) {
      let response: Response;
      try {
        // "manual": a redirect is refused below, so answers only ever come from Apple's own host.
        response = await fetch(`${host}/inApps/v1/subscriptions/${transactionId}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          redirect: "manual",
        });
      } catch {
        return { ok: false, reason: "unavailable" };
      }
      // Apple answers 404 when this environment has no such transaction; try the next one.
      if (response.status === 404) continue;
      // Our ids are pre-checked, so a 400 is Apple refusing something unexpected: keep the cached plan, never end it.
      if (response.status === 400) return { ok: false, reason: "unavailable" };
      if (response.status === 401) {
        console.warn("app store api refused our token");
        return { ok: false, reason: "not_configured" };
      }
      if (response.status !== 200) return { ok: false, reason: "unavailable" };
      const subscription = parseStatusResponse(await response.json().catch(() => null), this.#config.bundleId);
      // An answer we cannot read is Apple's format changing, not a lapsed plan: keep what we had.
      if (subscription === null) return { ok: false, reason: "unavailable" };
      // A sandbox transaction claimed by the production host (or the reverse) is not trusted.
      if (subscription.environment !== environment) return { ok: false, reason: "unavailable" };
      return { ok: true, subscription };
    }
    return { ok: false, reason: "not_found" };
  }

  async #apiToken(): Promise<string> {
    const now = this.#now();
    if (this.#token !== null && now - this.#token.issuedAt < API_TOKEN_REUSE_SECONDS * 1000) return this.#token.value;
    const value = await signApiToken(this.#config, now);
    this.#token = { value, issuedAt: now };
    return value;
  }
}
