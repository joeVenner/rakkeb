/**
 * POST /v1/session: {identityToken, nonce} -> {token, expiresAt, expiresIn[, appAccountToken]}. `expiresIn`
 * (seconds) lets the phone time the session by its own clock, which may be off. Production also returns the
 * `appAccountToken` the phone must set on every Pro purchase (see accounts.ts).
 *
 * The one route that runs without a relay session, so it is limited per IP and answers every failure with the
 * same 401 except staging's "signed in, but not on the list" (403), which the app needs to tell apart. Signing
 * in does not need a subscription: buying one comes after.
 */
import { AppleJwksVerifier } from "../auth/apple";
import { AccountStore, appAccountTokenFor } from "../auth/accounts";
import { accountTokenSecret, denialToError } from "../auth";
import { allowedSubjects, MIN_SECRET_CHARS, mintSession, SESSION_TTL_SECONDS } from "../auth/session";
import type { Env } from "../env";
import { HttpError } from "../lib/errors";
import { parseBody } from "../lib/http";
import { SessionRequestSchema } from "../schemas";

const MAX_SESSION_BODY_BYTES = 16 * 1024;

/** One verifier per audience per isolate, so Apple's keys are fetched once, not per request. */
const verifiers = new Map<string, AppleJwksVerifier>();

function verifierFor(audience: string): AppleJwksVerifier {
  let verifier = verifiers.get(audience);
  if (verifier === undefined) {
    verifier = new AppleJwksVerifier(audience);
    verifiers.set(audience, verifier);
  }
  return verifier;
}

export interface SessionDeps {
  readonly verifier?: (audience: string) => Pick<AppleJwksVerifier, "verify">;
  readonly now?: () => number;
}

export async function handleSession(request: Request, env: Env, deps: SessionDeps = {}): Promise<Response> {
  // Dev uses a static token and has no sign-in.
  if (env.AUTH_MODE === "dev") throw new HttpError(404, "not_found", "No such endpoint.");
  if (request.method !== "POST") throw new HttpError(405, "method_not_allowed", "Use POST.");
  const isStaging = env.AUTH_MODE === "staging";
  const audience = env.APPLE_AUDIENCE ?? "";
  const secret = env.SESSION_SECRET ?? "";
  if (env.SESSION_LIMITER === undefined || audience.length === 0 || secret.length < MIN_SECRET_CHARS || (!isStaging && (env.USAGE_DB === undefined || accountTokenSecret(env) === null))) {
    throw denialToError({ reason: "not_configured" }, false);
  }
  // Cloudflare always sets this; without it there is no key to limit on, so refuse rather than share one bucket.
  const ip = request.headers.get("cf-connecting-ip");
  if (ip === null) throw denialToError({ reason: "not_configured" }, false);
  if (!(await env.SESSION_LIMITER.limit({ key: ip })).success) throw denialToError({ reason: "rate_limited" }, false);

  const body = await parseBody(request, SessionRequestSchema, MAX_SESSION_BODY_BYTES);
  const identity = await (deps.verifier ?? verifierFor)(audience).verify(body.identityToken, body.nonce);
  if (!identity.ok) throw denialToError(identity.denial, true);
  const sub = identity.value.sub;
  const now = (deps.now ?? Date.now)();
  const headers = { "Cache-Control": "no-store" };
  if (isStaging) {
    // Never log the sub: Workers logs are not the place for account ids.
    if (!allowedSubjects(env.STAGING_ALLOWED_SUBS).has(sub)) {
      throw new HttpError(403, "forbidden", "This Apple account is not on the staging list.");
    }
    const session = await mintSession(secret, "staging", sub, now);
    return Response.json({ ...session, expiresIn: SESSION_TTL_SECONDS }, { headers });
  }
  // Checked above; repeated so the types narrow.
  const tokenSecret = accountTokenSecret(env);
  if (env.USAGE_DB === undefined || tokenSecret === null) throw denialToError({ reason: "not_configured" }, false);
  await new AccountStore(env.USAGE_DB).ensureUser(sub, now);
  const session = await mintSession(secret, "production", sub, now);
  const appAccountToken = await appAccountTokenFor(tokenSecret, sub);
  return Response.json({ ...session, expiresIn: SESSION_TTL_SECONDS, appAccountToken }, { headers });
}
