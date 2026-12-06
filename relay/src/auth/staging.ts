/**
 * Staging auth: a relay session token (see session.ts) for an Apple account on the
 * STAGING_ALLOWED_SUBS allowlist, rate limited per account. No App Store entitlement
 * and no hours meter: staging serves only the allowlisted developer accounts.
 */
import { bearerToken, sessionId } from "./dev";
import { allowedSubjects, verifySession } from "./session";
import type { AuthResult, Authenticator, Principal } from "./types";

export interface StagingAuthConfig {
  readonly sessionSecret: string | undefined;
  readonly allowedSubs: string | undefined;
  readonly limiter: RateLimit | undefined;
  readonly now?: () => number;
}

export class StagingAuthenticator implements Authenticator {
  readonly #config: StagingAuthConfig;

  constructor(config: StagingAuthConfig) {
    this.#config = config;
  }

  async authenticate(request: Request): Promise<AuthResult> {
    const { sessionSecret, allowedSubs, limiter, now = Date.now } = this.#config;
    // Fail closed: without a limiter there is no abuse bound, so nobody gets in.
    if (limiter === undefined) return { ok: false, denial: { reason: "not_configured" } };
    const token = bearerToken(request);
    if (token === null) return { ok: false, denial: { reason: "missing_token" } };
    const session = await verifySession(sessionSecret, "staging", token, now());
    if (!session.ok) return { ok: false, denial: session.denial };
    // Re-checked on every request: removing an account from the list revokes its open sessions.
    if (!allowedSubjects(allowedSubs).has(session.value.sub)) return { ok: false, denial: { reason: "no_entitlement" } };
    const { success } = await limiter.limit({ key: session.value.sub });
    if (!success) return { ok: false, denial: { reason: "rate_limited" } };
    const principal: Principal = { userId: session.value.sub, mode: "staging", sessionId: sessionId(request) };
    return { ok: true, principal };
  }
}
