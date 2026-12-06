/**
 * Live probe against a running local relay (`DEV_TOKEN=... bash scripts/dev.sh`).
 * Measures client-side latencies (p50 / min / max over RUNS) and parts-check accuracy
 * against test/fixtures/truth.json. Costs real Meta and Deepgram calls (a few cents).
 *
 * Usage: DEV_TOKEN=... node test/live-probe.mjs [baseUrl] [runs]
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] ?? "http://127.0.0.1:8787";
const RUNS = Number(process.argv[3] ?? 5);
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(BASE).hostname)) throw new Error("The probe sends DEV_TOKEN, so it only talks to a local relay.");
const TOKEN = process.env.DEV_TOKEN;
if (!TOKEN) throw new Error("Set DEV_TOKEN to the value the dev server uses.");
const FIX = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const image = (name) => readFileSync(join(FIX, name)).toString("base64");
const truth = JSON.parse(readFileSync(join(FIX, "truth.json"), "utf8"));
const headers = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", "X-Session-Id": "probe-session-0001" };

// The relay grounds turns in its bundled catalogue (plan §11 M2), so the probe names real steps by id.
const LACK_START = { productId: "lack", stepIndex: 0 };
const LACK_SCREWS = { productId: "lack", stepIndex: 2 };
const LACK_LEGS = { productId: "lack", stepIndex: 3 };

const p50 = (xs) => {
  const s = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  if (s.length === 0) return null;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};
const stats = (xs) => {
  const s = xs.filter((x) => typeof x === "number");
  return { p50: p50(s), min: s.length ? Math.min(...s) : null, max: s.length ? Math.max(...s) : null, n: s.length };
};

/** Streams one /v1/turn and timestamps each event on arrival. */
async function turn(transcript, img) {
  const t0 = performance.now();
  const res = await fetch(`${BASE}/v1/turn`, { method: "POST", headers, body: JSON.stringify({ ...LACK_START, transcript, image: img, history: [] }) });
  if (!res.ok) throw new Error(`turn HTTP ${res.status}: ${await res.text()}`);
  const out = { ack: null, firstText: null, firstPoint: null, total: null, text: "", points: [], done: null, error: null };
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += value;
    let i;
    while ((i = buf.indexOf("\n\n")) !== -1) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const ev = /^event: (.+)$/m.exec(block)?.[1];
      const data = JSON.parse(/^data: (.+)$/m.exec(block)?.[1] ?? "{}");
      const t = Math.round(performance.now() - t0);
      if (ev === "ack") out.ack ??= t;
      if (ev === "text") {
        out.firstText ??= t;
        out.text += data.delta;
      }
      if (ev === "point") {
        out.firstPoint ??= t;
        out.points.push({ phrase: data.phrase, objects: data.objects?.length ?? 0, samMs: data.samMs, error: data.error });
      }
      if (ev === "done") out.done = data;
      if (ev === "error") out.error = data;
    }
  }
  out.total = Math.round(performance.now() - t0);
  return out;
}

async function timedJson(path, body) {
  const t0 = performance.now();
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const json = await res.json();
  return { ms: Math.round(performance.now() - t0), status: res.status, json };
}

async function tts(text) {
  const t0 = performance.now();
  const res = await fetch(`${BASE}/v1/tts`, { method: "POST", headers, body: JSON.stringify({ text }) });
  if (!res.ok) return { status: res.status, body: await res.text() };
  const reader = res.body.getReader();
  let first = null;
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    first ??= Math.round(performance.now() - t0);
    bytes += value.byteLength;
  }
  return { status: 200, firstByte: first, total: Math.round(performance.now() - t0), bytes, audioSeconds: bytes / 2 / 24000, rate: res.headers.get("x-audio-sample-rate") };
}

const report = {};

// 1. Turns: one question that needs pointing, one that does not.
const partsA = image("parts-a.jpg");
for (const [label, transcript] of [
  ["point", "Where is the Allen key?"],
  ["no-point", "What should I do first?"],
]) {
  const runs = [];
  for (let r = 0; r < RUNS; r += 1) runs.push(await turn(transcript, partsA));
  report[`turn:${label}`] = {
    ack: stats(runs.map((x) => x.ack)),
    firstText: stats(runs.map((x) => x.firstText)),
    textDone: stats(runs.map((x) => x.done?.timings?.textDoneMs)),
    firstPoint: stats(runs.map((x) => x.firstPoint)),
    samInTurn: stats(runs.flatMap((x) => x.points.map((p) => p.samMs))),
    total: stats(runs.map((x) => x.total)),
    markerRuns: runs.filter((x) => x.points.length > 0).length,
    reasoningTokens: stats(runs.map((x) => x.done?.usage?.reasoningTokens)),
    serviceTier: [...new Set(runs.map((x) => x.done?.serviceTier))],
    errors: runs.filter((x) => x.error).map((x) => x.error),
    samples: runs.slice(0, 2).map((x) => ({ text: x.text, points: x.points })),
  };
  console.log(label, JSON.stringify(report[`turn:${label}`]));
}

// 2. Segment alone.
const seg = [];
for (let r = 0; r < RUNS; r += 1) seg.push(await timedJson("/v1/segment", { image: partsA, prompt: "wooden dowel" }));
report.segment = { total: stats(seg.map((x) => x.ms)), samMs: stats(seg.map((x) => x.json.ms)), objects: seg.map((x) => x.json.objects?.length), points: seg[0]?.json.objects?.map((o) => o.polygons?.[0]?.length) };
console.log("segment", JSON.stringify(report.segment));

// 3. Parts-check accuracy vs truth, at several confidence floors (the relay returns objects >= 0.4).
const NOUN = { "wooden dowel": "wooden dowel", "round metal cam lock disc": "round metal cam lock disc", "black screw": "black screw", "silver screw": "silver screw", "L-shaped hex Allen key": "allen key", "table leg": "square white table leg" };
const floors = [0.4, 0.5, 0.6, 0.7, 0.8];
const accuracy = Object.fromEntries(floors.map((f) => [f, { exact: 0, total: 0, rows: [] }]));
const pcTimes = [];
for (const [file, items] of Object.entries(truth)) {
  if (file.startsWith("_")) continue;
  // parts-check only takes catalogue steps now, so accuracy against truth.json counts with /v1/segment directly
  // (the same SAM call parts-check makes per part kind)
  const last = { json: { parts: [] } };
  for (const name of Object.keys(items)) {
    const seg = await timedJson("/v1/segment", { image: image(file), prompt: NOUN[name] ?? name });
    const expected = typeof items[name] === "number" ? items[name] : items[name].count;
    last.json.parts.push({ name, expected, found: seg.json.objects?.length ?? 0, objects: seg.json.objects ?? [] });
  }
  for (const p of last.json.parts) {
    const approx = typeof items[p.name] === "object";
    for (const f of floors) {
      const found = p.objects.filter((o) => (o.confidence ?? 1) >= f).length;
      const row = { file, part: p.name, truth: p.expected, found, approx };
      accuracy[f].rows.push(row);
      if (!approx) {
        accuracy[f].total += 1;
        if (found === p.expected) accuracy[f].exact += 1;
      }
    }
  }
  console.log("parts", file, JSON.stringify((last.json.parts ?? []).map((p) => [p.name, p.expected, p.found, p.objects.map((o) => o.confidence?.toFixed(2))])));
}
for (let r = 0; r < RUNS; r += 1) {
  const pc = await timedJson("/v1/parts-check", { ...LACK_SCREWS, image: partsA });
  pcTimes.push({ ms: pc.ms, samMs: pc.json.timings?.samMs, summary: pc.json.parts?.some((p) => p.status !== "ok") });
}
report.partsCheck = {
  latency: stats(pcTimes.map((x) => x.ms)),
  latencyWithSummary: stats(pcTimes.filter((x) => x.summary).map((x) => x.ms)),
  samParallel: stats(pcTimes.map((x) => x.samMs)),
  accuracy: Object.fromEntries(floors.map((f) => [f, `${accuracy[f].exact}/${accuracy[f].total}`])),
  rowsAt04: accuracy[0.4].rows,
};

// 4. Check step (low effort) on the half-built table.
const cs = [];
for (let r = 0; r < Math.min(RUNS, 3); r += 1) cs.push(await timedJson("/v1/check-step", { ...LACK_LEGS, image: image("half-built.jpg") }));
report.checkStep = { total: stats(cs.map((x) => x.ms)), verdicts: cs.map((x) => (x.status === 200 ? { ok: x.json.ok, issues: x.json.issues, say: x.json.say, reasoning: x.json.usage?.reasoningTokens } : { status: x.status, error: x.json.error })) };
console.log("check-step", JSON.stringify(report.checkStep));

// 5. TTS time to first audio byte.
const tt = [];
for (let r = 0; r < RUNS; r += 1) tt.push(await tts("The hex key is at the top right. Turn each cam lock clockwise until it stops."));
report.tts = { firstByte: stats(tt.map((x) => x.firstByte)), total: stats(tt.map((x) => x.total)), audioSeconds: tt[0]?.audioSeconds, rate: tt[0]?.rate, status: tt.map((x) => x.status) };
console.log("tts", JSON.stringify(report.tts));

console.log("\nREPORT", JSON.stringify(report, null, 1));
