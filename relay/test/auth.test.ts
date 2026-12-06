/**
 * Staging auth: Apple identity tokens (signed here with a throwaway RSA key), relay
 * session tokens, the allowlist, rate limits, the kill switch and route gating.
 * Hermetic: Apple's key set is injected, no network.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { APPLE_ISSUER, APPLE_KEYS_URL, AppleJwksVerifier, fetchAppleKeys } from "../src/auth/apple";
import { bytesToBase64Url, sha256Hex } from "../src/auth/encoding";
import { mintSession, SESSION_TTL_SECONDS, verifySession } from "../src/auth/session";
import type { Env } from "../src/env";
import { handleRequest, isDisabled } from "../src/index";
import { handleSession } from "../src/routes/session";
import { makeCtx, mockFetch, museSse, sseResponse, TORALD_SIDE, fixtureBase64 } from "./helpers";

const AUDIENCE = "com.joevenner.rakkeb";
const SECRET = "session-secret-test-0123456789abcdef";
const SUB = "000123.0a1b2c3d4e5f.0456";
const NONCE = "nonce-test-0123456789";
const NOW = Date.UTC(2026, 10, 10, 12, 0, 0);
const NOW_S = NOW / 1000;
const KID = "test-kid-1";

let privateKey: CryptoKey;
let publicJwk: JsonWebKey;
let otherPrivateKey: CryptoKey;

beforeAll(async () => {
  const params = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
  const pair = (await crypto.subtle.generateKey(params, true, ["sign", "verify"])) as CryptoKeyPair;
  privateKey = pair.privateKey;
  publicJwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey;
  otherPrivateKey = ((await crypto.subtle.generateKey(params, true, ["sign", "verify"])) as CryptoKeyPair).privateKey;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const json64 = (value: unknown): string => bytesToBase64Url(new TextEncoder().encode(JSON.stringify(value)));

async function appleToken(
  claims: Record<string, unknown> = {},
  header: Record<string, unknown> = {},
  key: CryptoKey = privateKey,
): Promise<string> {
  const head = json64({ alg: "RS256", kid: KID, ...header });
  const body = json64({ iss: APPLE_ISSUER, aud: AUDIENCE, sub: SUB, iat: NOW_S - 30, exp: NOW_S + 570, nonce: await sha256Hex(NONCE), ...claims });
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${bytesToBase64Url(signature)}`;
}

function keysFetcher(): { fetch: () => Promise<unknown>; calls: () => number } {
  let calls = 0;
  return {
    fetch: async () => {
      calls += 1;
      return { keys: [{ ...publicJwk, kid: KID, alg: "RS256", use: "sig" }] };
    },
    calls: () => calls,
  };
}

function verifier(now = NOW): { v: AppleJwksVerifier; calls: () => number } {
  const keys = keysFetcher();
  return { v: new AppleJwksVerifier(AUDIENCE, keys.fetch, () => now), calls: keys.calls };
}

describe("AppleJwksVerifier", () => {
  it("accepts a valid token and returns the sub", async () => {
    const result = await verifier().v.verify(await appleToken(), NONCE);
    expect(result).toEqual({ ok: true, value: { sub: SUB, expiresAt: NOW_S + 570 } });
  });

  const rejects: ReadonlyArray<[string, () => Promise<string>, string?]> = [
    ["alg none", async () => (await appleToken({}, { alg: "none" })).replace(/\.[^.]+$/, ".")],
    ["alg HS256", () => appleToken({}, { alg: "HS256" })],
    ["a bad signature", () => appleToken({}, {}, otherPrivateKey)],
    ["an unknown kid", () => appleToken({}, { kid: "other-kid" })],
    ["the wrong audience", () => appleToken({ aud: "com.example.other" })],
    ["the wrong issuer", () => appleToken({ iss: "https://evil.example" })],
    ["an expired token", () => appleToken({ exp: NOW_S - 120 })],
    ["an iat in the future", () => appleToken({ iat: NOW_S + 600 })],
    ["an iat older than Apple's 10 minutes", () => appleToken({ iat: NOW_S - 3600, exp: NOW_S + 600 })],
    ["a missing nonce", () => appleToken({ nonce: undefined })],
    ["a nonce mismatch", () => appleToken(), "nonce-other-0123456789"],
    ["a malformed sub", () => appleToken({ sub: "a b" })],
  ];
  for (const [label, make, nonce] of rejects) {
    it(`rejects ${label}`, async () => {
      const result = await verifier().v.verify(await make(), nonce ?? NONCE);
      expect(result).toEqual({ ok: false, denial: { reason: "invalid_token" } });
    });
  }

  it("rejects garbage without fetching keys", async () => {
    const { v, calls } = verifier();
    expect((await v.verify("not.a.jwt", NONCE)).ok).toBe(false);
    expect((await v.verify("x".repeat(9000), NONCE)).ok).toBe(false);
    expect(calls()).toBe(0);
  });

  it("caches Apple's keys and throttles refetches for unknown kids", async () => {
    let clock = NOW;
    const keys = keysFetcher();
    const v = new AppleJwksVerifier(AUDIENCE, keys.fetch, () => clock);
    expect((await v.verify(await appleToken(), NONCE)).ok).toBe(true);
    expect((await v.verify(await appleToken(), NONCE)).ok).toBe(true);
    expect(keys.calls()).toBe(1);
    for (let i = 0; i < 5; i += 1) await v.verify(await appleToken({}, { kid: `random-${i}` }), NONCE);
    expect(keys.calls()).toBe(1);
    clock += 61_000;
    await v.verify(await appleToken({ iat: (clock / 1000) - 30, exp: clock / 1000 + 500 }, { kid: "random-x" }), NONCE);
    expect(keys.calls()).toBe(2);
  });

  it("shares one key fetch between concurrent sign-ins on a cold isolate", async () => {
    const { v, calls } = verifier();
    const token = await appleToken();
    const results = await Promise.all([v.verify(token, NONCE), v.verify(token, NONCE), v.verify(token, NONCE)]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(calls()).toBe(1);
  });

  it("fetches Apple's keys with a redirect mode Workers accept, and refuses a redirect", async () => {
    const seen: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      seen.push(init);
      expect(url).toBe(APPLE_KEYS_URL);
      return seen.length === 1
        ? Response.json({ keys: [] })
        : new Response(null, { status: 302, headers: { Location: "https://evil.example/keys" } });
    }));
    // Workers throw on redirect "error" (only "follow" and "manual" exist at the edge)
    await expect(fetchAppleKeys()).resolves.toEqual({ keys: [] });
    expect(seen[0]?.redirect).toBe("manual");
    await expect(fetchAppleKeys()).rejects.toThrow("apple keys 302");
  });

  it("fails closed when Apple's keys cannot be fetched", async () => {
    const v = new AppleJwksVerifier(AUDIENCE, async () => {
      throw new Error("offline");
    }, () => NOW);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect((await v.verify(await appleToken(), NONCE)).ok).toBe(false);
  });
});

describe("session tokens", () => {
  it("round-trips", async () => {
    const { token, expiresAt } = await mintSession(SECRET, "staging", SUB, NOW);
    expect(expiresAt).toBe(NOW_S + SESSION_TTL_SECONDS);
    expect(await verifySession(SECRET, "staging", token, NOW + 1000)).toEqual({ ok: true, value: { aud: "staging", sub: SUB, iat: NOW_S, exp: expiresAt } });
  });

  it("rejects a tampered payload, another secret, and expiry", async () => {
    const { token } = await mintSession(SECRET, "staging", SUB, NOW);
    const [prefix, , mac] = token.split(".");
    const forged = `${prefix}.${json64({ v: 1, sub: "someone-else", iat: NOW_S, exp: NOW_S + 3600 })}.${mac}`;
    expect((await verifySession(SECRET, "staging", forged, NOW)).ok).toBe(false);
    expect((await verifySession(`${SECRET}-other`, "staging", token, NOW)).ok).toBe(false);
    expect((await verifySession(SECRET, "staging", token, NOW + SESSION_TTL_SECONDS * 1000)).ok).toBe(false);
    expect((await verifySession(SECRET, "staging", "rks1.e30.AAAA", NOW)).ok).toBe(false);
  });

  it("never accepts a token from another environment, even with the same secret", async () => {
    const { token } = await mintSession(SECRET, "staging", SUB, NOW);
    expect((await verifySession(SECRET, "production", token, NOW)).ok).toBe(false);
  });

  it("fails closed on a missing or short secret", async () => {
    const { token } = await mintSession(SECRET, "staging", SUB, NOW);
    expect(await verifySession(undefined, "staging", token, NOW)).toEqual({ ok: false, denial: { reason: "not_configured" } });
    expect(await verifySession("short", "staging", token, NOW)).toEqual({ ok: false, denial: { reason: "not_configured" } });
  });
});

function limiter(allow = true): RateLimit & { keys: string[] } {
  const keys: string[] = [];
  return { keys, limit: async ({ key }) => (keys.push(key), { success: allow }) };
}

function stagingEnv(overrides: Partial<Env> = {}): Env {
  return {
    META_API_KEY: "meta-test-0000000000000000",
    AUTH_MODE: "staging",
    APPLE_AUDIENCE: AUDIENCE,
    SESSION_SECRET: SECRET,
    STAGING_ALLOWED_SUBS: ` other.sub , ${SUB} `,
    RATE_LIMITER: limiter(),
    SESSION_LIMITER: limiter(),
    ...overrides,
  };
}

function sessionRequest(body: unknown, ip = "203.0.113.7"): Request {
  return new Request("https://relay.test/v1/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
    body: JSON.stringify(body),
  });
}

async function signIn(env: Env, token?: string, nonce = NONCE): Promise<Response> {
  const { v } = verifier();
  return handleSession(sessionRequest({ identityToken: token ?? (await appleToken()), nonce }), env, { verifier: () => v, now: () => NOW });
}

describe("POST /v1/session", () => {
  it("mints a session for an allowlisted account", async () => {
    const env = stagingEnv();
    const res = await signIn(env);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { token: string; expiresAt: number; expiresIn: number };
    expect(body.expiresAt).toBe(NOW_S + SESSION_TTL_SECONDS);
    expect(body.expiresIn).toBe(SESSION_TTL_SECONDS);
    expect((await verifySession(SECRET, "staging", body.token, NOW)).ok).toBe(true);
    expect((env.SESSION_LIMITER as RateLimit & { keys: string[] }).keys).toEqual(["203.0.113.7"]);
  });

  it("answers 403 for a valid Apple account that is not on the list", async () => {
    await expect(signIn(stagingEnv({ STAGING_ALLOWED_SUBS: "other.sub" }))).rejects.toMatchObject({ status: 403, code: "forbidden" });
    await expect(signIn(stagingEnv({ STAGING_ALLOWED_SUBS: undefined }))).rejects.toMatchObject({ status: 403 });
  });

  it("answers 401 for a bad identity token or nonce", async () => {
    await expect(signIn(stagingEnv(), await appleToken({ aud: "x" }))).rejects.toMatchObject({ status: 401, code: "unauthorized" });
    await expect(signIn(stagingEnv(), undefined, "nonce-other-0123456789")).rejects.toMatchObject({ status: 401 });
  });

  it("answers 429 when the per-IP limit is hit, before reading the body", async () => {
    await expect(signIn(stagingEnv({ SESSION_LIMITER: limiter(false) }))).rejects.toMatchObject({ status: 429, code: "rate_limited" });
  });

  it("fails closed without a limiter, audience or strong secret", async () => {
    for (const env of [stagingEnv({ SESSION_LIMITER: undefined }), stagingEnv({ APPLE_AUDIENCE: "" }), stagingEnv({ SESSION_SECRET: "short" })]) {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      await expect(signIn(env)).rejects.toMatchObject({ status: 401 });
    }
  });

  it("does not exist in dev, and fails closed in production without the account database", async () => {
    const dev = stagingEnv({ AUTH_MODE: "dev" });
    expect((await handleRequest(sessionRequest({ identityToken: "a.b.c", nonce: NONCE }), dev, makeCtx())).status).toBe(404);
    expect((await handleRequest(new Request("https://relay.test/v1/session"), dev, makeCtx())).status).toBe(404);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const mode of [undefined, "production"]) {
      const res = await handleRequest(sessionRequest({ identityToken: "a.b.c", nonce: NONCE }), stagingEnv({ AUTH_MODE: mode }), makeCtx());
      expect(res.status).toBe(401);
    }
    expect((await handleRequest(new Request("https://relay.test/v1/session"), stagingEnv(), makeCtx())).status).toBe(405);
  });

  it("rejects a malformed body with 400", async () => {
    const res = await handleRequest(sessionRequest({ identityToken: "a.b.c", nonce: "short" }), stagingEnv(), makeCtx());
    expect(res.status).toBe(400);
  });
});

describe("staging routes", () => {
  const IMAGE = fixtureBase64("parts-a.jpg");

  async function turn(env: Env, token: string | null): Promise<Response> {
    mockFetch(() => sseResponse(museSse(["Fit the side panel first."])));
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token !== null) headers.Authorization = `Bearer ${token}`;
    const request = new Request("https://relay.test/v1/turn", {
      method: "POST",
      headers,
      body: JSON.stringify({ ...TORALD_SIDE, transcript: "Which side goes first?", image: IMAGE, history: [] }),
    });
    return handleRequest(request, env, makeCtx());
  }

  it("serves a valid session for an allowlisted account, limited per account", async () => {
    const env = stagingEnv();
    const { token } = await mintSession(SECRET, "staging", SUB, Date.now());
    const res = await turn(env, token);
    expect(res.status).toBe(200);
    expect((env.RATE_LIMITER as RateLimit & { keys: string[] }).keys).toEqual([SUB]);
  });

  it("rejects no token, a forged token and an expired one with 401", async () => {
    const { token } = await mintSession(`${SECRET}-other`, "staging", SUB, Date.now());
    const old = await mintSession(SECRET, "staging", SUB, Date.now() - (SESSION_TTL_SECONDS + 10) * 1000);
    expect((await turn(stagingEnv(), null)).status).toBe(401);
    expect((await turn(stagingEnv(), token)).status).toBe(401);
    expect((await turn(stagingEnv(), old.token)).status).toBe(401);
  });

  it("revokes open sessions when the account leaves the list", async () => {
    const { token } = await mintSession(SECRET, "staging", SUB, Date.now());
    expect((await turn(stagingEnv({ STAGING_ALLOWED_SUBS: "other.sub" }), token)).status).toBe(403);
  });

  it("answers 429 over the per-account limit", async () => {
    const { token } = await mintSession(SECRET, "staging", SUB, Date.now());
    const res = await turn(stagingEnv({ RATE_LIMITER: limiter(false) }), token);
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("rate_limited");
  });

  it("fails closed without the rate limit binding", async () => {
    const { token } = await mintSession(SECRET, "staging", SUB, Date.now());
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect((await turn(stagingEnv({ RATE_LIMITER: undefined }), token)).status).toBe(401);
  });

  it("does not accept a staging session token in dev mode", async () => {
    const { token } = await mintSession(SECRET, "staging", SUB, Date.now());
    expect((await turn(stagingEnv({ AUTH_MODE: "dev", DEV_TOKEN: "dev-token-test-1234567890" }), token)).status).toBe(401);
  });
});

describe("kill switch", () => {
  it("pauses on any value but unset, empty, false or 0", () => {
    for (const on of ["true", "TRUE", " true\n", "1", "yes", "paused"]) expect(isDisabled(on)).toBe(true);
    for (const off of [undefined, "", " ", "false", "FALSE", "0", "false\n"]) expect(isDisabled(off)).toBe(false);
  });

  it("refuses sign-in without a client IP", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const request = new Request("https://relay.test/v1/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identityToken: "a.b.c", nonce: NONCE }),
    });
    expect((await handleRequest(request, stagingEnv(), makeCtx())).status).toBe(401);
  });

  it("answers 503 to sign-in and every route, but keeps /health", async () => {
    const env = stagingEnv({ DISABLED: "true" });
    const { token } = await mintSession(SECRET, "staging", SUB, Date.now());
    const sign = await handleRequest(sessionRequest({ identityToken: await appleToken(), nonce: NONCE }), env, makeCtx());
    expect(sign.status).toBe(503);
    const routed = await handleRequest(
      new Request("https://relay.test/v1/turn", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: "{}" }),
      env,
      makeCtx(),
    );
    expect(routed.status).toBe(503);
    expect((env.RATE_LIMITER as RateLimit & { keys: string[] }).keys).toEqual([]);
    expect((await handleRequest(new Request("https://relay.test/health"), env, makeCtx())).status).toBe(200);
  });
});
