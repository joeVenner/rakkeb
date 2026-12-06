/**
 * Dev-only authentication: one static bearer token from the environment.
 * NOT FOR PRODUCTION. Selected only when AUTH_MODE is exactly "dev".
 */
import type { AuthResult, Authenticator, Entitlement, Principal, UsageMeter, UsageStatus, VerifyResult } from "./types";

/** Reads `Authorization: Bearer <token>`; null when absent or malformed. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header === null) return null;
  const match = /^Bearer ([A-Za-z0-9._~+/=-]{8,512})$/.exec(header.trim());
  return match ? (match[1] ?? null) : null;
}

/** Reads `X-Session-Id` (a client UUID) for metering; null when absent or malformed. */
export function sessionId(request: Request): string | null {
  const value = request.headers.get("x-session-id");
  return value !== null && /^[A-Za-z0-9-]{8,64}$/.test(value) ? value : null;
}

/** Compares two strings in time independent of where they differ (hashes first so lengths match). */
export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < va.length; i += 1) diff |= (va[i] ?? 0) ^ (vb[i] ?? 0);
  return diff === 0;
}

/** Loopback hosts `wrangler dev` serves on; dev auth refuses every other host, so a stray AUTH_MODE=dev in a deploy stays closed. */
const LOCAL_HOSTS: ReadonlySet<string> = new Set(["127.0.0.1", "localhost", "[::1]"]);

export class DevTokenAuthenticator implements Authenticator {
  readonly #token: string | undefined;

  constructor(token: string | undefined) {
    this.#token = token;
  }

  async authenticate(request: Request): Promise<AuthResult> {
    // Fail closed: a missing or short DEV_TOKEN must not mean "open".
    if (this.#token === undefined || this.#token.length < 16) return { ok: false, denial: { reason: "not_configured" } };
    if (!LOCAL_HOSTS.has(new URL(request.url).hostname)) return { ok: false, denial: { reason: "not_configured" } };
    const presented = bearerToken(request);
    if (presented === null) return { ok: false, denial: { reason: "missing_token" } };
    if (!(await constantTimeEqual(presented, this.#token))) return { ok: false, denial: { reason: "invalid_token" } };
    const principal: Principal = { userId: "dev", mode: "dev", sessionId: sessionId(request) };
    return { ok: true, principal };
  }
}

/** Dev meter: never blocks, reports zero use. */
export class UnmeteredUsage implements UsageMeter {
  async charge(_principal: Principal, entitlement: Entitlement): Promise<VerifyResult<UsageStatus>> {
    return { ok: true, value: { usedSeconds: 0, capSeconds: entitlement.capSeconds } };
  }
}
