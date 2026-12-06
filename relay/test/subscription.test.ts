/**
 * Production Pro: App Store lookups, linking purchases to accounts, the live-time meter, the production
 * auth chain and the sign-in / subscription routes. Hermetic: D1 is in-memory SQLite, Apple is mocked.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountStore, appAccountTokenFor, FIRST_REQUEST_SECONDS } from "../src/auth/accounts";
import {
  AppStoreServerApi,
  PRODUCTION_API,
  parseStatusResponse,
  SANDBOX_API,
  signApiToken,
  type AppStoreConfig,
  type StoreLookup,
  type StoreSubscription,
  type SubscriptionSource,
} from "../src/auth/appStore";
import { base64UrlJson, base64UrlToBytes, bytesToBase64Url } from "../src/auth/encoding";
import { MONTHLY_PRODUCT_ID, planFor, WEEKLY_PRODUCT_ID } from "../src/auth/plans";
import {
  D1UsageMeter,
  ProductionAuthenticator,
  RECHECK_MS,
  RETRY_MS,
  SANDBOX_CAP_SECONDS,
  SANDBOX_PERIOD,
  SubscriptionService,
} from "../src/auth/production";
import { mintSession, verifySession } from "../src/auth/session";
import type { Entitlement, Principal } from "../src/auth/types";
import type { Env } from "../src/env";
import { handleRequest } from "../src/index";
import { handleSession } from "../src/routes/session";
import { handleSubscription } from "../src/routes/subscription";
import { makeD1 } from "./d1";
import { makeCtx, mockFetch } from "./helpers";

const BUNDLE = "com.joevenner.rakkeb";
const SECRET = "session-secret-test-0123456789abcdef";
const SUB = "000123.0a1b2c3d4e5f.0456";
const OTHER = "000999.ffffffffffff.0999";
const TOKEN_SECRET = "account-token-secret-test-0123456789";
const NOW = Date.UTC(2026, 10, 18, 12, 0, 0);
const DAY = 24 * 3600 * 1000;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const json64 = (value: unknown): string => bytesToBase64Url(new TextEncoder().encode(JSON.stringify(value)));
/** Apple's JWS shape; the relay reads the payload only (trusted by TLS), so the signature is a dummy. */
const jws = (payload: Record<string, unknown>): string => `${json64({ alg: "ES256" })}.${json64(payload)}.c2ln`;

interface TxOptions {
  readonly status?: number;
  readonly productId?: string;
  readonly token?: string | null;
  readonly expires?: number;
  readonly start?: number;
  readonly environment?: string;
  readonly revoked?: boolean;
  readonly grace?: number;
  readonly originalTransactionId?: string;
}

async function statusBody(options: TxOptions = {}, bundleId = BUNDLE): Promise<Record<string, unknown>> {
  const token = options.token === undefined ? await appAccountTokenFor(TOKEN_SECRET, SUB) : options.token;
  const tx: Record<string, unknown> = {
    bundleId,
    transactionId: "2000000000000002",
    originalTransactionId: options.originalTransactionId ?? "2000000000000001",
    productId: options.productId ?? MONTHLY_PRODUCT_ID,
    purchaseDate: options.start ?? NOW - DAY,
    expiresDate: options.expires ?? NOW + 29 * DAY,
    environment: options.environment ?? "Production",
    type: "Auto-Renewable Subscription",
  };
  if (token !== null) tx.appAccountToken = token.toUpperCase();
  if (options.revoked === true) tx.revocationDate = NOW - 1000;
  const item: Record<string, unknown> = { status: options.status ?? 1, originalTransactionId: tx.originalTransactionId, signedTransactionInfo: jws(tx) };
  if (options.grace !== undefined) item.signedRenewalInfo = jws({ gracePeriodExpiresDate: options.grace });
  return { environment: "Production", bundleId, data: [{ subscriptionGroupIdentifier: "21000000", lastTransactions: [item] }] };
}

async function subscriptionOf(options: TxOptions = {}): Promise<StoreSubscription> {
  const parsed = parseStatusResponse(await statusBody(options), BUNDLE);
  if (parsed === null) throw new Error("fixture did not parse");
  return parsed;
}

/** A SubscriptionSource that answers from a queue and counts calls. */
function fakeStore(...answers: StoreLookup[]): SubscriptionSource & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    lookup: async (id: string) => {
      calls.push(id);
      return answers.shift() ?? { ok: false, reason: "unavailable" };
    },
  };
}

const found = async (options: TxOptions = {}): Promise<StoreLookup> => ({ ok: true, subscription: await subscriptionOf(options) });

describe("appAccountTokenFor", () => {
  it("is a stable lowercase UUID per account that depends on the server secret", async () => {
    const token = await appAccountTokenFor(TOKEN_SECRET, SUB);
    expect(token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await appAccountTokenFor(TOKEN_SECRET, SUB)).toBe(token);
    expect(await appAccountTokenFor(TOKEN_SECRET, OTHER)).not.toBe(token);
    expect(await appAccountTokenFor(`${TOKEN_SECRET}-other`, SUB)).not.toBe(token);
  });
});

describe("plans", () => {
  it("caps the weekly plan below the monthly one, and knows nothing else", () => {
    expect(planFor(WEEKLY_PRODUCT_ID)?.capSeconds).toBe(5400);
    expect(planFor(MONTHLY_PRODUCT_ID)?.capSeconds).toBe(18_000);
    expect(planFor("com.joevenner.rakkeb.pro.lifetime")).toBeNull();
  });
});

describe("parseStatusResponse", () => {
  it("reads an active plan, with the token lowercased", async () => {
    const sub = await subscriptionOf();
    expect(sub).toMatchObject({ isActive: true, productId: MONTHLY_PRODUCT_ID, environment: "Production", expiresAt: NOW + 29 * DAY });
    expect(sub.appAccountToken).toBe(await appAccountTokenFor(TOKEN_SECRET, SUB));
  });

  it("extends access through a billing grace period", async () => {
    const sub = await subscriptionOf({ status: 4, expires: NOW - DAY, grace: NOW + 5 * DAY });
    expect(sub).toMatchObject({ isActive: true, expiresAt: NOW + 5 * DAY });
  });

  it("marks expired, billing-retry, revoked and refunded plans inactive", async () => {
    for (const status of [2, 3, 5]) expect((await subscriptionOf({ status })).isActive).toBe(false);
    expect((await subscriptionOf({ revoked: true })).isActive).toBe(false);
  });

  it("prefers an active plan over a lapsed one that expires later", async () => {
    const active = (await statusBody({ expires: NOW + DAY })).data as { lastTransactions: unknown[] }[];
    const lapsed = (await statusBody({ status: 2, expires: NOW + 9 * DAY, originalTransactionId: "9" })).data as { lastTransactions: unknown[] }[];
    const body = { bundleId: BUNDLE, data: [{ lastTransactions: [...(lapsed[0]?.lastTransactions ?? []), ...(active[0]?.lastTransactions ?? [])] }] };
    expect(parseStatusResponse(body, BUNDLE)).toMatchObject({ isActive: true, expiresAt: NOW + DAY });
  });

  it("ignores another app's response and malformed transactions", async () => {
    expect(parseStatusResponse(await statusBody({}, "com.other.app"), BUNDLE)).toBeNull();
    expect(parseStatusResponse({ bundleId: BUNDLE, data: [{ lastTransactions: [{ status: 1, signedTransactionInfo: "x" }] }] }, BUNDLE)).toBeNull();
    expect(parseStatusResponse(null, BUNDLE)).toBeNull();
  });
});

async function testConfig(allowSandbox = true): Promise<{ config: AppStoreConfig; publicKey: CryptoKey }> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const der = new Uint8Array((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer);
  const b64 = Buffer.from(der).toString("base64").replace(/(.{64})/g, "$1\n");
  const privateKeyPem = `-----BEGIN PRIVATE KEY-----\n${b64}\n-----END PRIVATE KEY-----\n`;
  return { config: { issuerId: "issuer-test-0000", keyId: "KEYTEST000", privateKeyPem, bundleId: BUNDLE, allowSandbox }, publicKey: pair.publicKey };
}

describe("signApiToken", () => {
  it("signs an ES256 token Apple can verify with our public key", async () => {
    const { config, publicKey } = await testConfig();
    const token = await signApiToken(config, NOW);
    const [head = "", body = "", sig = ""] = token.split(".");
    expect(base64UrlJson(head)).toEqual({ alg: "ES256", kid: "KEYTEST000", typ: "JWT" });
    expect(base64UrlJson(body)).toEqual({ iss: "issuer-test-0000", iat: NOW / 1000, exp: NOW / 1000 + 1200, aud: "appstoreconnect-v1", bid: BUNDLE });
    const signature = base64UrlToBytes(sig);
    expect(signature?.length).toBe(64);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, signature as Uint8Array, new TextEncoder().encode(`${head}.${body}`));
    expect(ok).toBe(true);
  });

  it("refuses a key that is not PEM", async () => {
    const { config } = await testConfig();
    await expect(signApiToken({ ...config, privateKeyPem: "not a key!" }, NOW)).rejects.toThrow();
  });
});

describe("AppStoreServerApi", () => {
  it("asks production with a bearer token and never follows redirects", async () => {
    const { config } = await testConfig();
    const body = await statusBody();
    const calls = mockFetch(() => Response.json(body));
    const lookup = await new AppStoreServerApi(config, () => NOW).lookup("2000000000000002");
    expect(lookup.ok).toBe(true);
    expect(calls.map((c) => c.url)).toEqual([`${PRODUCTION_API}/inApps/v1/subscriptions/2000000000000002`]);
    expect(calls[0]?.headers.get("authorization")).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    const init = (fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0]?.[1];
    expect(init?.redirect).toBe("manual");
  });

  it("falls back to the sandbox for App Review and TestFlight purchases, only when allowed", async () => {
    const body = await statusBody({ environment: "Sandbox" });
    const route = (url: string) => (url.startsWith(SANDBOX_API) ? Response.json(body) : new Response("{}", { status: 404 }));
    const { config } = await testConfig(true);
    const calls = mockFetch((c) => route(c.url));
    const lookup = await new AppStoreServerApi(config, () => NOW).lookup("2000000000000002");
    expect(lookup.ok && lookup.subscription.environment).toBe("Sandbox");
    expect(calls).toHaveLength(2);

    const closed = await testConfig(false);
    mockFetch((c) => route(c.url));
    expect(await new AppStoreServerApi(closed.config, () => NOW).lookup("2000000000000002")).toEqual({ ok: false, reason: "not_found" });
  });

  it("reports a refused key, Apple errors, redirects and network failures without throwing", async () => {
    const { config } = await testConfig();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const api = new AppStoreServerApi(config, () => NOW);
    mockFetch(() => new Response("{}", { status: 401 }));
    expect(await api.lookup("1")).toEqual({ ok: false, reason: "not_configured" });
    mockFetch(() => new Response("{}", { status: 500 }));
    expect(await api.lookup("1")).toEqual({ ok: false, reason: "unavailable" });
    mockFetch(() => new Response(null, { status: 302, headers: { Location: "https://evil.test" } }));
    expect(await api.lookup("1")).toEqual({ ok: false, reason: "unavailable" });
    mockFetch(() => {
      throw new TypeError("network down");
    });
    expect(await api.lookup("1")).toEqual({ ok: false, reason: "unavailable" });
  });

  it("distrusts an answer it cannot read or whose environment is not the host's", async () => {
    const { config } = await testConfig();
    const api = new AppStoreServerApi(config, () => NOW);
    mockFetch(() => Response.json({ bundleId: BUNDLE, data: "changed" }));
    expect(await api.lookup("1")).toEqual({ ok: false, reason: "unavailable" });
    const sandboxBody = await statusBody({ environment: "Sandbox" });
    mockFetch(() => Response.json(sandboxBody));
    expect(await api.lookup("1")).toEqual({ ok: false, reason: "unavailable" });
  });

  it("treats a 400 as Apple being unavailable, so a stored plan is kept", async () => {
    const { config } = await testConfig();
    const calls = mockFetch(() => new Response("{}", { status: 400 }));
    expect(await new AppStoreServerApi(config, () => NOW).lookup("1")).toEqual({ ok: false, reason: "unavailable" });
    expect(calls).toHaveLength(1);
  });

  it("never calls Apple for an id that is not a transaction id", async () => {
    const { config } = await testConfig();
    const calls = mockFetch(() => Response.json({}));
    expect(await new AppStoreServerApi(config, () => NOW).lookup("../../apps")).toEqual({ ok: false, reason: "not_found" });
    expect(calls).toHaveLength(0);
  });
});

function setup(now: { value: number }, ...answers: StoreLookup[]) {
  const { db, raw } = makeD1();
  const accounts = new AccountStore(db);
  const store = fakeStore(...answers);
  const service = new SubscriptionService(accounts, store, TOKEN_SECRET, () => now.value);
  return { db, raw, accounts, store, service };
}

describe("SubscriptionService", () => {
  it("links a purchase made for this account and grants the plan", async () => {
    const now = { value: NOW };
    const { service, store } = setup(now, await found());
    const outcome = await service.link(SUB, "2000000000000002");
    expect(outcome).toEqual({
      ok: true,
      entitlement: { productId: MONTHLY_PRODUCT_ID, expiresAt: NOW + 29 * DAY, periodStart: NOW - DAY, capSeconds: 18_000 },
    });
    expect(store.calls).toEqual(["2000000000000002"]);
    expect((await service.check(SUB)).ok).toBe(true);
  });

  it("refuses a purchase made for another account, or with no account token", async () => {
    const now = { value: NOW };
    const otherToken = await appAccountTokenFor(TOKEN_SECRET, OTHER);
    const { service } = setup(now, await found({ token: otherToken }), await found({ token: null }));
    expect(await service.link(SUB, "1")).toEqual({ ok: false, reason: "other_account" });
    expect(await service.link(SUB, "1")).toEqual({ ok: false, reason: "other_account" });
    expect((await service.check(SUB)).ok).toBe(false);
  });

  it("never lets one subscription unlock two accounts", async () => {
    const now = { value: NOW };
    const { service, accounts } = setup(now, await found());
    expect((await service.link(SUB, "1")).ok).toBe(true);
    // A forged-token purchase cannot be made, but the database refuses a second owner on its own as well.
    await accounts.ensureUser(OTHER, NOW);
    expect(await accounts.link(OTHER, await subscriptionOf(), NOW + DAY)).toBe("taken");
  });

  it("serves the stored plan without asking Apple until it lapses or is a day old", async () => {
    const now = { value: NOW };
    const { service, store } = setup(now, await found({ expires: NOW + 2 * DAY }), await found({ start: NOW + 2 * DAY, expires: NOW + 32 * DAY }));
    await service.link(SUB, "1");
    now.value = NOW + DAY - 1000;
    expect((await service.check(SUB)).ok).toBe(true);
    expect(store.calls).toHaveLength(1);
    // Renewed: the next period starts and the meter follows it.
    now.value = NOW + 2 * DAY + 1000;
    const renewed = await service.check(SUB);
    expect(renewed.ok && renewed.value.periodStart).toBe(NOW + 2 * DAY);
    expect(store.calls).toEqual(["1", "2000000000000001"]);
  });

  it("ends access when Apple reports a refund or no longer knows the subscription", async () => {
    const now = { value: NOW };
    const { service } = setup(now, await found(), await found({ revoked: true }), await found(), { ok: false, reason: "not_found" });
    await service.link(SUB, "1");
    now.value += RECHECK_MS;
    expect((await service.check(SUB)).ok).toBe(false);

    const again = setup({ value: NOW }, await found(), { ok: false, reason: "not_found" });
    await again.service.link(SUB, "1");
    const later = { value: NOW + RECHECK_MS };
    const service2 = new SubscriptionService(again.accounts, again.store, TOKEN_SECRET, () => later.value);
    expect((await service2.check(SUB)).ok).toBe(false);
  });

  it("keeps a still-valid plan when Apple is down, and asks at most once per retry window", async () => {
    const now = { value: NOW };
    const { service, store } = setup(now, await found({ expires: NOW + 2 * DAY }), { ok: false, reason: "unavailable" });
    await service.link(SUB, "1");
    now.value = NOW + RECHECK_MS;
    expect((await service.check(SUB)).ok).toBe(true);
    expect((await service.check(SUB)).ok).toBe(true);
    expect(store.calls).toHaveLength(2);
    now.value += RETRY_MS;
    await service.check(SUB);
    expect(store.calls).toHaveLength(3);
  });

  it("gives sandbox plans one small allowance shared by every renewal", async () => {
    const now = { value: NOW };
    const { service } = setup(now, await found({ environment: "Sandbox", productId: MONTHLY_PRODUCT_ID }));
    const outcome = await service.link(SUB, "1");
    expect(outcome.ok && outcome.entitlement).toMatchObject({ periodStart: SANDBOX_PERIOD, capSeconds: SANDBOX_CAP_SECONDS });
  });

  it("denies an account that never linked a purchase without calling Apple", async () => {
    const { service, store, accounts } = setup({ value: NOW });
    await accounts.ensureUser(SUB, NOW);
    expect(await service.check(SUB)).toEqual({ ok: false, denial: { reason: "no_entitlement" } });
    expect(await service.check("unknown")).toEqual({ ok: false, denial: { reason: "no_entitlement" } });
    expect(store.calls).toHaveLength(0);
  });
});

describe("D1UsageMeter", () => {
  const principal: Principal = { userId: SUB, mode: "production", sessionId: null };
  const plan = (capSeconds: number, periodStart = NOW - DAY): Entitlement => ({ productId: WEEKLY_PRODUCT_ID, expiresAt: NOW + DAY, periodStart, capSeconds });

  it("charges the gap between requests, at most two minutes, and a flat start", async () => {
    const store = new AccountStore(makeD1().db);
    await store.ensureUser(SUB, NOW);
    const meter = new D1UsageMeter(store);
    expect(await meter.charge(principal, plan(5400), NOW)).toEqual({ ok: true, value: { usedSeconds: FIRST_REQUEST_SECONDS, capSeconds: 5400 } });
    await meter.charge(principal, plan(5400), NOW + 30_000);
    expect(await store.usedSeconds(SUB, NOW - DAY)).toBe(45);
    await meter.charge(principal, plan(5400), NOW + 30_000 + 600_000);
    expect(await store.usedSeconds(SUB, NOW - DAY)).toBe(165);
    // An out-of-order request never subtracts time.
    await meter.charge(principal, plan(5400), NOW);
    expect(await store.usedSeconds(SUB, NOW - DAY)).toBe(165);
  });

  it("adds up closely spaced requests instead of rounding them to nothing", async () => {
    const store = new AccountStore(makeD1().db);
    await store.ensureUser(SUB, NOW);
    const meter = new D1UsageMeter(store);
    for (let i = 0; i < 100; i += 1) await meter.charge(principal, plan(5400), NOW + i * 900);
    expect(await store.usedSeconds(SUB, NOW - DAY)).toBe(FIRST_REQUEST_SECONDS + Math.floor(99 * 0.9));
  });

  it("refuses once the period's cap is used, and starts fresh in the next period", async () => {
    const { db } = makeD1();
    const store = new AccountStore(db);
    await store.ensureUser(SUB, NOW);
    const meter = new D1UsageMeter(store);
    await meter.charge(principal, plan(20), NOW);
    await meter.charge(principal, plan(20), NOW + 10_000);
    expect(await meter.charge(principal, plan(20), NOW + 11_000)).toEqual({
      ok: false,
      denial: { reason: "quota_exceeded", usedSeconds: 25, capSeconds: 20 },
    });
    expect((await meter.charge(principal, plan(20, NOW), NOW + 12_000)).ok).toBe(true);
  });
});

function limiter(allow = true): RateLimit & { keys: string[] } {
  const keys: string[] = [];
  return { keys, limit: async ({ key }) => (keys.push(key), { success: allow }) };
}

describe("ProductionAuthenticator", () => {
  async function request(sub = SUB, aud: "production" | "staging" = "production"): Promise<Request> {
    const { token } = await mintSession(SECRET, aud, sub, NOW);
    return new Request("https://relay.test/v1/turn", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  }

  async function auth(answers: StoreLookup[], link = true, allow = true) {
    const now = { value: NOW };
    const { service, accounts } = setup(now, ...answers);
    if (link) await service.link(SUB, "1");
    else await accounts.ensureUser(SUB, NOW);
    const rate = limiter(allow);
    return new ProductionAuthenticator({ sessionSecret: SECRET, limiter: rate, entitlements: service, usage: new D1UsageMeter(accounts), now: () => now.value });
  }

  it("lets a subscriber in and meters the request", async () => {
    const result = await (await auth([await found()])).authenticate(await request());
    expect(result).toEqual({ ok: true, principal: { userId: SUB, mode: "production", sessionId: null } });
  });

  it("refuses without a plan, over the rate limit, with a staging token, or unconfigured", async () => {
    expect(await (await auth([], false)).authenticate(await request())).toEqual({ ok: false, denial: { reason: "no_entitlement" } });
    expect(await (await auth([await found()], true, false)).authenticate(await request())).toEqual({ ok: false, denial: { reason: "rate_limited" } });
    expect(await (await auth([await found()])).authenticate(await request(SUB, "staging"))).toEqual({ ok: false, denial: { reason: "invalid_token" } });
    const closed = new ProductionAuthenticator({ sessionSecret: SECRET, limiter: limiter(), entitlements: null, usage: null });
    expect(await closed.authenticate(await request())).toEqual({ ok: false, denial: { reason: "not_configured" } });
  });
});

describe("production routes", () => {
  const NONCE = "nonce-test-0123456789";

  function prodEnv(db: D1Database, overrides: Partial<Env> = {}): Env {
    return {
      META_API_KEY: "meta-test-0000000000000000",
      APPLE_AUDIENCE: BUNDLE,
      SESSION_SECRET: SECRET,
      RATE_LIMITER: limiter(),
      SESSION_LIMITER: limiter(),
      USAGE_DB: db,
      ACCOUNT_TOKEN_SECRET: TOKEN_SECRET,
      ...overrides,
    };
  }

  it("refuses production sign-in without the account-token secret", async () => {
    const { db } = makeD1();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const request = new Request("https://relay.test/v1/session", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.7" },
      body: JSON.stringify({ identityToken: "a.b.c", nonce: NONCE }),
    });
    await expect(handleSession(request, prodEnv(db, { ACCOUNT_TOKEN_SECRET: "short" }))).rejects.toMatchObject({ status: 401 });
  });

  it("signs in without a plan and hands back the account's purchase token", async () => {
    const { db, raw } = makeD1();
    const request = new Request("https://relay.test/v1/session", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.7" },
      body: JSON.stringify({ identityToken: "a.b.c", nonce: NONCE }),
    });
    const verifier = () => ({ verify: async () => ({ ok: true as const, value: { sub: SUB, expiresAt: NOW / 1000 + 600 } }) });
    const res = await handleSession(request, prodEnv(db), { verifier, now: () => NOW });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string; appAccountToken: string };
    expect(body.appAccountToken).toBe(await appAccountTokenFor(TOKEN_SECRET, SUB));
    expect((await verifySession(SECRET, "production", body.token, NOW)).ok).toBe(true);
    expect(raw.prepare("SELECT count(*) AS n FROM users").get()).toEqual(expect.objectContaining({ n: 1 }));
  });

  async function subscription(env: Env, body: unknown, sub = SUB): Promise<Response> {
    const { token } = await mintSession(SECRET, "production", sub, Date.now());
    const request = new Request("https://relay.test/v1/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "CF-Connecting-IP": "203.0.113.7" },
      body: JSON.stringify(body),
    });
    return handleRequest(request, env, makeCtx());
  }

  async function appStoreEnv(db: D1Database): Promise<Env> {
    const { config } = await testConfig();
    return prodEnv(db, { APPSTORE_ISSUER_ID: config.issuerId, APPSTORE_KEY_ID: config.keyId, APPSTORE_PRIVATE_KEY: config.privateKeyPem, APPSTORE_ALLOW_SANDBOX: "true" });
  }

  it("links a purchase, reports the plan, and refuses one bought for another account", async () => {
    const { db } = makeD1();
    const env = await appStoreEnv(db);
    const now = Date.now();
    const mine = await statusBody({ start: now - DAY, expires: now + 6 * DAY, productId: WEEKLY_PRODUCT_ID });
    mockFetch(() => Response.json(mine));
    const linked = await subscription(env, { transactionId: "2000000000000002" });
    expect(linked.status).toBe(200);
    expect(await linked.json()).toEqual({ active: true, productId: WEEKLY_PRODUCT_ID, expiresAt: now + 6 * DAY, usedSeconds: 0, capSeconds: 5400 });

    const read = await subscription(env, {});
    expect(((await read.json()) as { active: boolean }).active).toBe(true);

    const theirs = await statusBody({ token: await appAccountTokenFor(TOKEN_SECRET, OTHER), originalTransactionId: "3000000000000001" });
    mockFetch(() => Response.json(theirs));
    const refused = await subscription(env, { transactionId: "3000000000000002" });
    expect(refused.status).toBe(409);
  });

  it("does not exist in staging or dev, and fails closed without the App Store key", async () => {
    const { db } = makeD1();
    for (const mode of ["staging", "dev"]) expect((await subscription(prodEnv(db, { AUTH_MODE: mode }), {})).status).toBe(404);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect((await subscription(prodEnv(db), {})).status).toBe(401);
  });

  it("keeps Pro routes closed to a signed-in account with no plan", async () => {
    const { db } = makeD1();
    const env = await appStoreEnv(db);
    await new AccountStore(db).ensureUser(SUB, NOW);
    const { token } = await mintSession(SECRET, "production", SUB, Date.now());
    const res = await handleRequest(
      new Request("https://relay.test/v1/turn", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: "{}" }),
      env,
      makeCtx(),
    );
    expect(res.status).toBe(403);
  });

  it("limits linking per IP before calling Apple", async () => {
    const { db } = makeD1();
    const env = { ...(await appStoreEnv(db)), SESSION_LIMITER: limiter(false) };
    const calls = mockFetch(() => Response.json({}));
    expect((await subscription(env, { transactionId: "2000000000000002" })).status).toBe(429);
    expect((await subscription(env, {})).status).toBe(200);
    expect(calls).toHaveLength(0);
  });

  it("rejects a malformed transaction id before calling Apple", async () => {
    const { db } = makeD1();
    const calls = mockFetch(() => Response.json({}));
    const res = await subscription(await appStoreEnv(db), { transactionId: "abc" });
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});
