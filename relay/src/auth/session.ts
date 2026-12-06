/**
 * Relay session tokens: `rks1.<payload>.<mac>`, HMAC-SHA256 over the payload with
 * SESSION_SECRET. Minted by POST /v1/session after Apple sign-in; presented as
 * `Authorization: Bearer` on every other route. Stateless: revocation is by
 * allowlist (re-checked per request) or by rotating the secret.
 */
import { base64UrlJson, base64UrlToBytes, bytesToBase64Url } from "./encoding";
import type { VerifyResult } from "./types";

const PREFIX = "rks1";
/** Short enough that a leaked token lapses within a working day; signing in again is one Face ID. */
export const SESSION_TTL_SECONDS = 6 * 3600;
/** 256-bit secrets come out of `openssl rand -base64 32` as 44 characters. */
export const MIN_SECRET_CHARS = 32;

/** Which deployment a token is for, so a token never crosses environments even if a secret is reused. */
export type SessionAudience = "staging" | "production";

export interface SessionClaims {
  readonly aud: SessionAudience;
  readonly sub: string;
  readonly iat: number;
  readonly exp: number;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** Signs a session for `sub`; the secret must already be checked with `MIN_SECRET_CHARS`. */
export async function mintSession(
  secret: string,
  aud: SessionAudience,
  sub: string,
  nowMs: number,
): Promise<{ token: string; expiresAt: number }> {
  const iat = Math.floor(nowMs / 1000);
  const claims: SessionClaims & { v: 1 } = { v: 1, aud, sub, iat, exp: iat + SESSION_TTL_SECONDS };
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(claims)));
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(`${PREFIX}.${payload}`)));
  return { token: `${PREFIX}.${payload}.${bytesToBase64Url(mac)}`, expiresAt: claims.exp };
}

/** Checks the MAC (constant time, via WebCrypto verify), version, audience and expiry. */
export async function verifySession(
  secret: string | undefined,
  aud: SessionAudience,
  token: string,
  nowMs: number,
): Promise<VerifyResult<SessionClaims>> {
  if (secret === undefined || secret.length < MIN_SECRET_CHARS) return { ok: false, denial: { reason: "not_configured" } };
  const invalid: VerifyResult<SessionClaims> = { ok: false, denial: { reason: "invalid_token" } };
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX) return invalid;
  const [, payload = "", rawMac = ""] = parts;
  const mac = base64UrlToBytes(rawMac);
  if (mac === null || mac.length !== 32) return invalid;
  const signed = new TextEncoder().encode(`${PREFIX}.${payload}`);
  if (!(await crypto.subtle.verify("HMAC", await hmacKey(secret), mac, signed))) return invalid;
  const claims = base64UrlJson(payload);
  if (claims === null || claims.v !== 1 || claims.aud !== aud) return invalid;
  const { sub, iat, exp } = claims;
  if (typeof sub !== "string" || typeof iat !== "number" || typeof exp !== "number") return invalid;
  const now = Math.floor(nowMs / 1000);
  if (exp <= now || exp - iat > SESSION_TTL_SECONDS || iat > now + 60) return invalid;
  return { ok: true, value: { aud, sub, iat, exp } };
}

/** Parses the comma-separated allowlist; an unset or empty list allows nobody. */
export function allowedSubjects(raw: string | undefined): ReadonlySet<string> {
  return new Set((raw ?? "").split(",").map((s) => s.trim()).filter((s) => s.length > 0));
}
