/**
 * Worker bindings. Secrets come only from `wrangler secret` (production) or the
 * process environment / a runtime-only `.dev.vars` (local dev); never from source.
 */
export interface Env {
  /** Meta Model API key (Standard tier). Required. */
  readonly META_API_KEY?: string;
  /** Deepgram key for Aura-2 TTS. Optional: /v1/tts answers 503 without it. */
  readonly DEEPGRAM_API_KEY?: string;
  /** Static bearer token accepted when AUTH_MODE is "dev". */
  readonly DEV_TOKEN?: string;
  /** "dev" (static token, loopback), "staging" (allowlisted Apple accounts); anything else selects the production chain. */
  readonly AUTH_MODE?: string;
  /** HMAC key for relay session tokens (32+ chars, `wrangler secret`). */
  readonly SESSION_SECRET?: string;
  /** Comma-separated Apple `sub`s allowed in staging (`wrangler secret`). Empty allows nobody. */
  readonly STAGING_ALLOWED_SUBS?: string;
  /** Expected `aud` of Apple identity tokens: the app's bundle id. */
  readonly APPLE_AUDIENCE?: string;
  /** Kill switch: "true" answers 503 to everything but /health (`wrangler secret put DISABLED`). */
  readonly DISABLED?: string;
  /** Per-account request limit (Workers rate limiting binding). */
  readonly RATE_LIMITER?: RateLimit;
  /** Per-IP limit for POST /v1/session. */
  readonly SESSION_LIMITER?: RateLimit;
  /** Pro accounts and usage (production only; see schema/d1.sql). */
  readonly USAGE_DB?: D1Database;
  /** App Store Connect In-App Purchase key: issuer id, key id and the .p8 PEM (`wrangler secret`). */
  readonly APPSTORE_ISSUER_ID?: string;
  readonly APPSTORE_KEY_ID?: string;
  readonly APPSTORE_PRIVATE_KEY?: string;
  /** HMAC key for each account's StoreKit appAccountToken (`wrangler secret`, 32+ chars). Never rotate it. */
  readonly ACCOUNT_TOKEN_SECRET?: string;
  /** "true" also looks purchases up in the sandbox, where App Review and TestFlight buy (small lifetime cap). */
  readonly APPSTORE_ALLOW_SANDBOX?: string;
}
