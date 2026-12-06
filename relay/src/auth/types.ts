/**
 * Auth and usage contracts.
 *
 * Production flow (plan section 9): Sign in with Apple identity token -> App Store
 * Pro subscription -> live-time cap per billing period in D1. The phone trades its
 * Apple identity token for a relay session token once (POST /v1/session); routes
 * check that token. Dev (static token, loopback only) and staging (allowlisted
 * Apple accounts) skip the subscription and the meter.
 */

export type AuthMode = "dev" | "staging" | "production";

export interface Principal {
  /** Stable user id: Apple `sub` in staging and production, "dev" in the spike. */
  readonly userId: string;
  readonly mode: AuthMode;
  /** Live-session id from the `X-Session-Id` header, used for metering. */
  readonly sessionId: string | null;
}

export type Denial =
  | { readonly reason: "missing_token" | "invalid_token" | "not_configured" }
  | { readonly reason: "no_entitlement" }
  | { readonly reason: "rate_limited" }
  | { readonly reason: "quota_exceeded"; readonly usedSeconds: number; readonly capSeconds: number };

export type AuthResult = { readonly ok: true; readonly principal: Principal } | { readonly ok: false; readonly denial: Denial };

/** Decides who is calling. Must fail closed. */
export interface Authenticator {
  authenticate(request: Request): Promise<AuthResult>;
}

/** Claims we keep from a verified Sign in with Apple identity token. */
export interface AppleIdentity {
  readonly sub: string;
  readonly expiresAt: number;
}

export type VerifyResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly denial: Denial };

/**
 * Verifies a Sign in with Apple identity token (JWT): signature against Apple's
 * JWKS (https://appleid.apple.com/auth/keys), `iss`, `aud` = our bundle id, `exp`,
 * `iat`, and that its `nonce` claim is the SHA-256 of the raw `nonce` the app sent.
 */
export interface AppleIdentityVerifier {
  verify(identityToken: string, nonce: string): Promise<VerifyResult<AppleIdentity>>;
}

export interface Entitlement {
  readonly productId: string;
  /** Access ends here, unix ms. */
  readonly expiresAt: number;
  /** Start of the billing period being metered, unix ms. */
  readonly periodStart: number;
  /** Live-session seconds this plan allows per billing period. */
  readonly capSeconds: number;
}

/**
 * Checks an active Pro subscription: the one linked to the account in D1, refreshed
 * from the App Store Server API when it lapses or has not been checked for a while.
 */
export interface EntitlementChecker {
  check(userId: string): Promise<VerifyResult<Entitlement>>;
}

export interface UsageStatus {
  readonly usedSeconds: number;
  readonly capSeconds: number;
}

/**
 * Meters live-session time against the plan's cap for the current billing period.
 * Each request adds the time since the account's previous request, capped at
 * IDLE_GAP_CAP_SECONDS so a call left open while the person works does not burn
 * the allowance.
 */
export interface UsageMeter {
  /** Refuses once the cap is reached; otherwise records the elapsed time. */
  charge(principal: Principal, entitlement: Entitlement, nowMs: number): Promise<VerifyResult<UsageStatus>>;
}

export const IDLE_GAP_CAP_SECONDS = 120;
