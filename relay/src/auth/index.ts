/**
 * Picks the authenticator for this request and maps denials to HTTP errors.
 */
import type { Env } from "../env";
import { HttpError } from "../lib/errors";
import { DevTokenAuthenticator } from "./dev";
import { AccountStore, MIN_ACCOUNT_TOKEN_SECRET_CHARS } from "./accounts";
import { AppStoreServerApi, type SubscriptionSource } from "./appStore";
import { D1UsageMeter, ProductionAuthenticator, SubscriptionService } from "./production";
import { StagingAuthenticator } from "./staging";
import type { Authenticator, Denial, Principal } from "./types";

/** One App Store client per key per isolate, so its API token is reused between requests. */
const storeClients = new Map<string, AppStoreServerApi>();

/** The App Store Server API client, or null while its key or the bundle id is missing. */
export function subscriptionSource(env: Env): SubscriptionSource | null {
  const { APPSTORE_ISSUER_ID: issuerId, APPSTORE_KEY_ID: keyId, APPSTORE_PRIVATE_KEY: privateKeyPem, APPLE_AUDIENCE: bundleId } = env;
  if (!issuerId || !keyId || !privateKeyPem || !bundleId) return null;
  const allowSandbox = env.APPSTORE_ALLOW_SANDBOX === "true";
  const cacheKey = `${issuerId}|${keyId}|${bundleId}|${allowSandbox}`;
  let client = storeClients.get(cacheKey);
  if (client === undefined) {
    client = new AppStoreServerApi({ issuerId, keyId, privateKeyPem, bundleId, allowSandbox });
    storeClients.set(cacheKey, client);
  }
  return client;
}

/** ACCOUNT_TOKEN_SECRET, or null while it is missing or too short. */
export function accountTokenSecret(env: Env): string | null {
  const secret = env.ACCOUNT_TOKEN_SECRET ?? "";
  return secret.length >= MIN_ACCOUNT_TOKEN_SECRET_CHARS ? secret : null;
}

/** Production subscriptions, or null until D1, the App Store key and the account-token secret are configured. */
export function subscriptionService(env: Env): SubscriptionService | null {
  const source = subscriptionSource(env);
  const tokenSecret = accountTokenSecret(env);
  if (env.USAGE_DB === undefined || source === null || tokenSecret === null) return null;
  return new SubscriptionService(new AccountStore(env.USAGE_DB), source, tokenSecret);
}

/** "dev" and "staging" must be set explicitly; anything else (including unset) gets the production chain. */
export function selectAuthenticator(env: Env): Authenticator {
  if (env.AUTH_MODE === "dev") return new DevTokenAuthenticator(env.DEV_TOKEN);
  if (env.AUTH_MODE === "staging") {
    return new StagingAuthenticator({ sessionSecret: env.SESSION_SECRET, allowedSubs: env.STAGING_ALLOWED_SUBS, limiter: env.RATE_LIMITER });
  }
  const entitlements = subscriptionService(env);
  const usage = env.USAGE_DB === undefined ? null : new D1UsageMeter(new AccountStore(env.USAGE_DB));
  return new ProductionAuthenticator({ sessionSecret: env.SESSION_SECRET, limiter: env.RATE_LIMITER, entitlements, usage });
}

export function denialToError(denial: Denial, hadToken: boolean): HttpError {
  switch (denial.reason) {
    case "missing_token":
    case "invalid_token":
      return new HttpError(401, "unauthorized", "Sign in again.");
    case "not_configured":
      // Same answer as a bad token, so callers cannot probe how the relay is configured.
      console.warn("auth not configured");
      return new HttpError(401, "unauthorized", "Sign in again.");
    case "no_entitlement":
      return new HttpError(403, "forbidden", "Pro is not active on this account.");
    case "rate_limited":
      return new HttpError(429, "rate_limited", "Too many requests. Wait a moment.");
    case "quota_exceeded":
      return new HttpError(429, "quota_exceeded", "Your Pro time for this billing period is used up.");
  }
}

/**
 * Authenticates or throws.
 * @throws HttpError 401/403/429 depending on the denial
 */
export async function requirePrincipal(request: Request, env: Env): Promise<Principal> {
  const result = await selectAuthenticator(env).authenticate(request);
  if (!result.ok) throw denialToError(result.denial, request.headers.has("authorization"));
  return result.principal;
}
