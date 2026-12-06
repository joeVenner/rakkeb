/**
 * Sign in with Apple identity-token verification (RS256 JWT against Apple's JWKS).
 *
 * The phone signs in with Apple once and trades the identity token (valid ~10 min)
 * for a relay session token at POST /v1/session; this verifier is used only there.
 */
import { base64UrlJson, base64UrlToBytes, sha256Hex } from "./encoding";
import type { AppleIdentity, AppleIdentityVerifier, VerifyResult } from "./types";

export const APPLE_ISSUER = "https://appleid.apple.com";
export const APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";

/** Clock skew we tolerate on `iat` / `exp`. */
const SKEW_SECONDS = 60;
/** Apple issues identity tokens for 10 minutes; an older `iat` is a replay, whatever `exp` says. */
const MAX_TOKEN_AGE_SECONDS = 600 + SKEW_SECONDS;
/** A JWKS fetch result is reused for this long. */
const KEYS_TTL_MS = 6 * 3600 * 1000;
/** An unknown `kid` triggers at most one refetch per this interval, so random kids cannot hammer Apple. */
const REFETCH_MIN_INTERVAL_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;
const MAX_TOKEN_CHARS = 8192;

export type JwksFetcher = () => Promise<unknown>;

interface KeyCache {
  keys: Map<string, CryptoKey>;
  fetchedAt: number;
  lastAttemptAt: number;
  /** The fetch in progress, shared so concurrent sign-ins on a cold isolate wait for it instead of failing. */
  inFlight: Promise<void> | null;
}

export const fetchAppleKeys: JwksFetcher = async () => {
  // Workers reject redirect "error"; "manual" hands back a 3xx unfollowed, which the status check refuses,
  // so keys only ever come from Apple's own URL.
  const response = await fetch(APPLE_KEYS_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: "manual" });
  if (response.status !== 200) throw new Error(`apple keys ${response.status}`);
  return response.json();
};

async function importKeys(jwks: unknown): Promise<Map<string, CryptoKey>> {
  const out = new Map<string, CryptoKey>();
  const list = (jwks as { keys?: unknown } | null)?.keys;
  if (!Array.isArray(list)) return out;
  for (const jwk of list.slice(0, 16)) {
    if (typeof jwk !== "object" || jwk === null) continue;
    const { kid, kty, alg, n, e } = jwk as Record<string, unknown>;
    if (typeof kid !== "string" || kty !== "RSA" || alg !== "RS256" || typeof n !== "string" || typeof e !== "string") continue;
    try {
      const key = await crypto.subtle.importKey("jwk", { kty, n, e, alg, ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
      out.set(kid, key);
    } catch {
      // a malformed key is skipped; the others still verify
    }
  }
  return out;
}

const deny = (reason: "invalid_token" | "not_configured"): VerifyResult<AppleIdentity> => ({ ok: false, denial: { reason } });

/**
 * Verifies `alg` (RS256 only), the signature against Apple's key for `kid`, `iss`, `aud`, `exp`, `iat` and the
 * nonce (the token's `nonce` claim must be the SHA-256 hex of the raw nonce the app sends alongside).
 */
export class AppleJwksVerifier implements AppleIdentityVerifier {
  readonly #audience: string;
  readonly #fetchKeys: JwksFetcher;
  readonly #now: () => number;
  readonly #cache: KeyCache = { keys: new Map(), fetchedAt: 0, lastAttemptAt: Number.NEGATIVE_INFINITY, inFlight: null };

  constructor(audience: string, fetchKeys: JwksFetcher = fetchAppleKeys, now: () => number = Date.now) {
    this.#audience = audience;
    this.#fetchKeys = fetchKeys;
    this.#now = now;
  }

  async verify(identityToken: string, nonce: string): Promise<VerifyResult<AppleIdentity>> {
    if (this.#audience.length === 0) return deny("not_configured");
    if (identityToken.length > MAX_TOKEN_CHARS) return deny("invalid_token");
    const parts = identityToken.split(".");
    if (parts.length !== 3) return deny("invalid_token");
    const [rawHeader = "", rawPayload = "", rawSignature = ""] = parts;
    const header = base64UrlJson(rawHeader);
    const payload = base64UrlJson(rawPayload);
    const signature = base64UrlToBytes(rawSignature);
    if (header === null || payload === null || signature === null) return deny("invalid_token");
    // Only RS256: never "none", never an HMAC alg that would treat the public key as a secret.
    if (header.alg !== "RS256" || typeof header.kid !== "string" || header.kid.length > 64) return deny("invalid_token");

    const key = await this.#key(header.kid);
    if (key === null) return deny("invalid_token");
    const signed = new TextEncoder().encode(`${rawHeader}.${rawPayload}`);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signed))) return deny("invalid_token");

    const nowSeconds = Math.floor(this.#now() / 1000);
    const { iss, aud, exp, iat, sub } = payload;
    if (iss !== APPLE_ISSUER || aud !== this.#audience) return deny("invalid_token");
    if (typeof exp !== "number" || exp + SKEW_SECONDS <= nowSeconds) return deny("invalid_token");
    if (typeof iat !== "number" || iat > nowSeconds + SKEW_SECONDS || iat < nowSeconds - MAX_TOKEN_AGE_SECONDS) return deny("invalid_token");
    if (typeof sub !== "string" || !/^[A-Za-z0-9._-]{1,128}$/.test(sub)) return deny("invalid_token");
    if (typeof payload.nonce !== "string" || payload.nonce !== (await sha256Hex(nonce))) return deny("invalid_token");
    return { ok: true, value: { sub, expiresAt: exp } };
  }

  /** The key for `kid`, refetching Apple's set when it is stale or the kid is new (throttled). */
  async #key(kid: string): Promise<CryptoKey | null> {
    const now = this.#now();
    const fresh = now - this.#cache.fetchedAt < KEYS_TTL_MS;
    const known = this.#cache.keys.get(kid);
    if (known !== undefined && fresh) return known;
    if (this.#cache.inFlight === null) {
      if (now - this.#cache.lastAttemptAt < REFETCH_MIN_INTERVAL_MS) return known ?? null;
      this.#cache.lastAttemptAt = now;
      this.#cache.inFlight = this.#refresh(now).finally(() => {
        this.#cache.inFlight = null;
      });
    }
    await this.#cache.inFlight;
    return this.#cache.keys.get(kid) ?? null;
  }

  async #refresh(now: number): Promise<void> {
    try {
      const keys = await importKeys(await this.#fetchKeys());
      if (keys.size > 0) {
        this.#cache.keys = keys;
        this.#cache.fetchedAt = now;
      }
    } catch (err) {
      // Fails closed: the caller finds no key and answers 401.
      console.warn("apple keys fetch failed", err instanceof Error ? err.message : typeof err);
    }
  }
}
