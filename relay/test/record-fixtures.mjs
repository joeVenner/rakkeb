/**
 * Records raw upstream SSE bodies from the Meta Responses API for the mocked tests.
 * Reads the key from MODEL_API_KEY only and never writes it anywhere.
 * Usage: MODEL_API_KEY=... node test/record-fixtures.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const image = "data:image/jpeg;base64," + readFileSync(join(here, "fixtures/parts-a.jpg")).toString("base64");

async function record(name, body) {
  const res = await fetch("https://api.meta.ai/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.MODEL_API_KEY}`, "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  writeFileSync(join(here, "fixtures", name), text);
  console.log(name, text.length, "bytes");
}

await record("sam-cam-lock.sse", {
  model: "sam-3.1", stream: true, store: false,
  metadata: { include_confidence: "true", mask_encoding: "one_bit" },
  input: [{ type: "message", role: "user", content: [
    { type: "input_text", text: "round metal cam lock disc" },
    { type: "input_image", image_url: image },
  ] }],
});
await record("muse-point.sse", {
  model: "muse-spark-1.3", stream: true, store: false, reasoning: { effort: "minimal" },
  input: [
    { type: "message", role: "developer", content: [{ type: "input_text", text: "You help someone assemble furniture. If pointing at something in the photo helps, begin with <point>short noun phrase</point>, then answer in one short sentence." }] },
    { type: "message", role: "user", content: [
      { type: "input_text", text: "Where is the Allen key?" },
      { type: "input_image", image_url: image },
    ] },
  ],
});
