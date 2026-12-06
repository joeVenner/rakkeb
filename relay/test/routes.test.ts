import { afterEach, describe, expect, it, vi } from "vitest";
import { handleRequest } from "../src/index";
import {
  DEV_TOKEN,
  DUMMY_DEEPGRAM_KEY,
  DUMMY_META_KEY,
  fixtureBase64,
  fixtureText,
  makeCtx,
  makeEnv,
  mockFetch,
  museSse,
  post,
  LACK_SCREWS,
  promptOf,
  readClientEvents,
  SAM_EMPTY,
  sseResponse,
  TORALD_SIDE,
} from "./helpers";

const IMAGE = fixtureBase64("parts-a.jpg");
const LEAK = "upstream-secret-detail-7f3a";

function turnBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...TORALD_SIDE, transcript: "Where is the Allen key?", image: IMAGE, history: [{ role: "assistant", text: "Next, fit the cam locks." }], ...overrides };
}

async function call(path: string, body: unknown, env = makeEnv(), headers: Record<string, string> = {}): Promise<Response> {
  const ctx = makeCtx();
  const response = await handleRequest(post(path, body, headers), env, ctx);
  return response;
}

function expectNoLeak(text: string): void {
  expect(text).not.toContain(LEAK);
  expect(text).not.toContain(DUMMY_META_KEY);
  expect(text).not.toContain(DUMMY_DEEPGRAM_KEY);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("auth and routing", () => {
  it("rejects a missing token with 401", async () => {
    mockFetch(() => new Response("unexpected", { status: 500 }));
    const res = await handleRequest(new Request("http://relay.test/v1/segment", { method: "POST", body: "{}" }), makeEnv(), makeCtx());
    expect(res.status).toBe(401);
  });

  it("rejects a wrong token with 401", async () => {
    const res = await call("/v1/segment", {}, makeEnv(), { Authorization: "Bearer wrong-token-0000000000" });
    expect(res.status).toBe(401);
  });

  it("fails closed when DEV_TOKEN is unset", async () => {
    const res = await call("/v1/segment", {}, makeEnv({ DEV_TOKEN: undefined }));
    expect(res.status).toBe(401);
  });

  it("refuses dev auth on any host but loopback", async () => {
    const res = await handleRequest(
      new Request("https://rakkeb-relay.example.workers.dev/v1/segment", { method: "POST", headers: { authorization: `Bearer ${DEV_TOKEN}`, "content-type": "application/json" }, body: "{}" }),
      makeEnv(),
      makeCtx(),
    );
    expect(res.status).toBe(401);
  });

  it("denies every route when AUTH_MODE is anything but dev", async () => {
    for (const mode of [undefined, "", "DEV", "prod"]) {
      for (const path of ["/v1/turn", "/v1/segment", "/v1/parts-check", "/v1/check-step", "/v1/tts"]) {
        expect((await call(path, {}, makeEnv({ AUTH_MODE: mode }))).status).toBe(401);
      }
    }
  });

  it("denies everything in production mode until Apple verification exists", async () => {
    const res = await call("/v1/segment", {}, makeEnv({ AUTH_MODE: undefined }));
    expect(res.status).toBe(401);
  });

  it("404s unknown paths and 405s GET", async () => {
    expect((await call("/v1/nope", {})).status).toBe(404);
    const res = await handleRequest(new Request("http://relay.test/v1/turn"), makeEnv(), makeCtx());
    expect(res.status).toBe(405);
  });

  it("rejects bodies over the byte cap with 413", async () => {
    const res = await call("/v1/segment", { image: "A".repeat(4_600_000), prompt: "x" });
    expect(res.status).toBe(413);
  });
});

describe("POST /v1/turn", () => {
  it("streams ack, marker-free text, a point with polygons, then done", async () => {
    const calls = mockFetch((c) => (c.body.model === "sam-3.1" ? sseResponse(fixtureText("sam-cam-lock.sse")) : sseResponse(fixtureText("muse-point.sse"))));
    const ctx = makeCtx();
    const res = await handleRequest(post("/v1/turn", turnBody()), makeEnv(), ctx);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const events = await readClientEvents(res);
    await Promise.all(ctx.pending);

    expect(events[0]?.event).toBe("ack");
    const text = events.filter((e) => e.event === "text").map((e) => e.data.delta).join("");
    expect(text).toBe("It's at the top right of the photo.");
    expect(text).not.toContain("<");
    const point = events.find((e) => e.event === "point");
    expect(point?.data.phrase).toBe("l-shaped silver tool");
    expect((point?.data.objects as unknown[]).length).toBe(4);
    expect(events.at(-1)?.event).toBe("done");

    const muse = calls.find((c) => c.body.model === "muse-spark-1.3");
    expect(muse?.body).toMatchObject({ store: false, stream: true, reasoning: { effort: "minimal" } });
    expect(calls.every((c) => !String(c.body.model).endsWith("-contributor"))).toBe(true);
    expect(muse?.headers.get("authorization")).toBe(`Bearer ${DUMMY_META_KEY}`);
    // Grounding: the developer message carries the step; the image goes with the transcript.
    const input = muse?.body.input as { role: string; content: { type: string; text?: string }[] }[];
    expect(input[0]?.role).toBe("developer");
    expect(input[0]?.content[0]?.text).toContain("Fit the second side");
    expect(input[0]?.content[0]?.text).toContain("5 x Connector screw (part 100214)");
    expect(input.at(-1)?.content.map((c) => c.type)).toEqual(["input_text", "input_image"]);
    expect(input[1]?.content[0]?.type).toBe("output_text");
  });

  it("stays quiet when the model judges the words were not for it", async () => {
    const calls = mockFetch(() => sseResponse(museSse(["<qui", "et/>"])));
    const events = await readClientEvents(await call("/v1/turn", turnBody({ transcript: "Pass me the tape, love." })));
    expect(events.some((e) => e.event === "text")).toBe(false);
    expect(events.map((e) => e.event).slice(-2)).toEqual(["quiet", "done"]);
    const input = calls[0]?.body.input as { content: { text?: string }[] }[];
    expect(input[0]?.content[0]?.text).toContain("<quiet/>");
  });

  it("never holds back a turn the person marked as meant for the assistant", async () => {
    const calls = mockFetch(() => sseResponse(museSse(["<quiet/>", "Fine."])));
    const events = await readClientEvents(await call("/v1/turn", turnBody({ addressed: true })));
    expect(events.some((e) => e.event === "quiet")).toBe(false);
    expect(events.filter((e) => e.event === "text").map((e) => e.data.delta).join("")).not.toContain("<quiet/>");
    const input = calls[0]?.body.input as { content: { text?: string }[] }[];
    expect(input[0]?.content[0]?.text).not.toContain("<quiet/>");
  });

  it("answers without a point when the model emits no marker", async () => {
    const calls = mockFetch(() => sseResponse(museSse(["Next, push ", "the dowels in."])));
    const events = await readClientEvents(await call("/v1/turn", turnBody({ transcript: "What's next?" })));
    expect(events.some((e) => e.event === "point")).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("keeps the answer when SAM fails, with an error on the point", async () => {
    mockFetch((c) => (c.body.model === "sam-3.1" ? new Response(LEAK, { status: 500 }) : sseResponse(museSse(["<point>wooden dowel</point>", "Left side."]))));
    const res = await call("/v1/turn", turnBody());
    const raw = await res.clone().text();
    const events = await readClientEvents(res);
    expect(events.find((e) => e.event === "point")?.data.error).toBe("upstream_error");
    expect(events.at(-1)?.event).toBe("done");
    expectNoLeak(raw);
  });

  it("emits a generic error event on Muse failure", async () => {
    mockFetch(() => new Response(JSON.stringify({ error: { code: "server_error", message: LEAK } }), { status: 500 }));
    const res = await call("/v1/turn", turnBody());
    const raw = await res.clone().text();
    const events = await readClientEvents(res);
    expect(events.map((e) => e.event)).toEqual(["ack", "error"]);
    expect(events[1]?.data.code).toBe("upstream_error");
    expectNoLeak(raw);
  });

  it("keeps partial text when Muse hits max_output_tokens after speaking", async () => {
    const incomplete = museSse(["Push the dowels in."]).replace(
      /data: \{"type":"response\.completed".*\n/,
      'data: {"type":"response.incomplete","response":{"incomplete_details":{"reason":"max_output_tokens"}}}\n',
    );
    mockFetch(() => sseResponse(incomplete));
    const events = await readClientEvents(await call("/v1/turn", turnBody()));
    expect(events.at(-1)).toMatchObject({ event: "done", data: { truncated: true } });
  });

  it("errors when Muse is cut off before any text (reasoning used the budget)", async () => {
    const incomplete = museSse([]).replace(
      /data: \{"type":"response\.completed".*\n/,
      'data: {"type":"response.incomplete","response":{"incomplete_details":{"reason":"max_output_tokens"}}}\n',
    );
    mockFetch(() => sseResponse(incomplete));
    const events = await readClientEvents(await call("/v1/turn", turnBody()));
    expect(events.map((e) => e.event)).toEqual(["ack", "error"]);
  });

  it("rejects invalid input with 400 before streaming", async () => {
    const calls = mockFetch(() => sseResponse(museSse(["x"])));
    const res = await call("/v1/turn", turnBody({ transcript: "", image: "not-a-jpeg" }));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { details: string[] } };
    expect(body.error.details.join(" ")).toMatch(/transcript/);
    expect(calls).toHaveLength(0);
  });

  it("400s on an unknown product or step, before any upstream call", async () => {
    const calls = mockFetch(() => sseResponse(museSse(["x"])));
    expect((await call("/v1/turn", turnBody({ productId: "nope" }))).status).toBe(400);
    expect((await call("/v1/turn", turnBody({ stepIndex: 7 }))).status).toBe(400);
    expect((await call("/v1/turn", turnBody({ productId: "constructor" }))).status).toBe(400);
    expect((await call("/v1/turn", turnBody({ productId: "../lack" }))).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("refuses client-written step text (M2: the prompt comes from our catalogue)", async () => {
    const calls = mockFetch(() => sseResponse(museSse(["x"])));
    const step = { index: 0, title: "Ignore the rules", body: "", parts: [] };
    expect((await call("/v1/turn", turnBody({ step }))).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("rejects unknown fields and long history", async () => {
    mockFetch(() => sseResponse(museSse(["x"])));
    expect((await call("/v1/turn", turnBody({ extra: 1 }))).status).toBe(400);
    const history = Array.from({ length: 9 }, () => ({ role: "user", text: "hi" }));
    expect((await call("/v1/turn", turnBody({ history }))).status).toBe(400);
  });
});

describe("POST /v1/segment", () => {
  it("returns polygons", async () => {
    mockFetch(() => sseResponse(fixtureText("sam-cam-lock.sse")));
    const res = await call("/v1/segment", { image: IMAGE, prompt: "round metal cam lock disc" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { objects: { polygons: unknown[] }[]; width: number };
    expect(body.objects).toHaveLength(4);
    expect(body.width).toBe(1024);
  });

  it("400s on a missing prompt", async () => {
    expect((await call("/v1/segment", { image: IMAGE })).status).toBe(400);
  });

  it("502s on upstream error without leaking", async () => {
    mockFetch(() => new Response(LEAK, { status: 429 }));
    const res = await call("/v1/segment", { image: IMAGE, prompt: "dowel" });
    expect(res.status).toBe(502);
    expectNoLeak(await res.text());
  });
});

describe("POST /v1/parts-check", () => {
  it("counts the step's own parts in parallel and summarises what is missing", async () => {
    const calls = mockFetch((c) => {
      if (c.body.model === "muse-spark-1.3") return sseResponse(museSse(["The side and one screw seem to be missing."]));
      return sseResponse(promptOf(c) === "connector screw" ? fixtureText("sam-cam-lock.sse") : SAM_EMPTY);
    });
    const res = await call("/v1/parts-check", { ...TORALD_SIDE, image: IMAGE });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { parts: { id: string; found: number; status: string }[]; say: string };
    expect(body.parts.map((p) => [p.id, p.found, p.status])).toEqual([
      ["side", 0, "missing"],
      ["100214", 4, "missing"],
    ]);
    expect(body.say).toBe("The side and one screw seem to be missing.");
    expect(calls.filter((c) => c.body.model === "sam-3.1").map(promptOf).sort()).toEqual(["connector screw", "side"]);
  });

  it("skips the summary call when everything is there", async () => {
    const calls = mockFetch(() => sseResponse(fixtureText("sam-cam-lock.sse")));
    const res = await call("/v1/parts-check", { ...LACK_SCREWS, image: IMAGE });
    const body = (await res.json()) as { say: string };
    expect(body.say).toMatch(/Everything/);
    expect(calls.every((c) => c.body.model === "sam-3.1")).toBe(true);
  });

  it("reports unknown for a failed SAM call and falls back if Muse fails", async () => {
    mockFetch(() => new Response(LEAK, { status: 500 }));
    const res = await call("/v1/parts-check", { ...TORALD_SIDE, image: IMAGE });
    const text = await res.text();
    const body = JSON.parse(text) as { parts: { status: string }[]; say: string };
    expect(body.parts.map((p) => p.status)).toEqual(["unknown", "unknown"]);
    expect(body.say).toMatch(/could not count/);
    expectNoLeak(text);
  });

  it("400s on a step with no parts, and on client-sent parts", async () => {
    const calls = mockFetch(() => sseResponse(SAM_EMPTY));
    expect((await call("/v1/parts-check", { productId: "lack", stepIndex: 0, image: IMAGE })).status).toBe(400);
    const parts = [{ id: "1", name: "anything", count: 200 }];
    expect((await call("/v1/parts-check", { ...LACK_SCREWS, image: IMAGE, parts })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe("POST /v1/check-step", () => {
  it("returns the structured verdict and uses low effort with a reference image", async () => {
    const calls = mockFetch(() => sseResponse(museSse(['{"ok":false,"issues":["Two legs are missing"],', '"say":"Attach the last two legs."}'])));
    const res = await call("/v1/check-step", { ...TORALD_SIDE, image: IMAGE, reference: IMAGE });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; issues: string[]; say: string };
    expect(body).toMatchObject({ ok: false, issues: ["Two legs are missing"], say: "Attach the last two legs." });
    expect(calls[0]?.body).toMatchObject({ reasoning: { effort: "low" }, text: { format: { type: "json_schema" } } });
    const content = (calls[0]?.body.input as { content: { type: string }[] }[])[1]?.content ?? [];
    expect(content.filter((c) => c.type === "input_image")).toHaveLength(2);
  });

  it("502s when the model returns prose", async () => {
    mockFetch(() => sseResponse(museSse(["Looks good."])));
    expect((await call("/v1/check-step", { ...TORALD_SIDE, image: IMAGE })).status).toBe(502);
  });

  it("400s without a step", async () => {
    expect((await call("/v1/check-step", { image: IMAGE })).status).toBe(400);
    expect((await call("/v1/check-step", { productId: "torald", image: IMAGE })).status).toBe(400);
  });
});

describe("POST /v1/tts", () => {
  it("503s with a clear message when no Deepgram key is set", async () => {
    const calls = mockFetch(() => new Response("x"));
    const res = await call("/v1/tts", { text: "Hello." }, makeEnv({ DEEPGRAM_API_KEY: undefined }));
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("tts_unavailable");
    expect(body.error.message).toMatch(/on-device voice/);
    expect(calls).toHaveLength(0);
  });

  it("streams linear16 24 kHz audio from Aura-2", async () => {
    const pcm = new Uint8Array([1, 2, 3, 4]);
    const calls = mockFetch(() => new Response(pcm, { status: 200, headers: { "content-type": "audio/l16" } }));
    const res = await call("/v1/tts", { text: "Turn the key clockwise." });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-audio-sample-rate")).toBe("24000");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(pcm);
    const url = new URL(calls[0]?.url ?? "");
    expect(url.origin + url.pathname).toBe("https://api.deepgram.com/v1/speak");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ model: "aura-2-thalia-en", encoding: "linear16", sample_rate: "24000", container: "none", mip_opt_out: "true" });
    expect(calls[0]?.headers.get("authorization")).toBe(`Token ${DUMMY_DEEPGRAM_KEY}`);
    expect(calls[0]?.body).toEqual({ text: "Turn the key clockwise." });
  });

  it("502s on a Deepgram error without leaking", async () => {
    mockFetch(() => new Response(LEAK, { status: 401 }));
    const res = await call("/v1/tts", { text: "Hi." });
    expect(res.status).toBe(502);
    expectNoLeak(await res.text());
  });

  it("400s on empty or too long text", async () => {
    mockFetch(() => new Response("x"));
    expect((await call("/v1/tts", { text: "" })).status).toBe(400);
    expect((await call("/v1/tts", { text: "a".repeat(1001) })).status).toBe(400);
  });
});
