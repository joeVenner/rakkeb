import { parseImageStream } from "@meta-sam/parser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkJpeg } from "../src/lib/image";
import { readSseEvents } from "../src/lib/sse";
import { segment, toObjects } from "../src/sam";
import type { Snapshot } from "../src/schemas";
import { fixtureBase64, fixtureText, makeEnv, mockFetch, SAM_EMPTY, sseResponse } from "./helpers";

function snapshotOf(name: string): Snapshot {
  const base64 = fixtureBase64(name);
  const check = checkJpeg(base64);
  if (!check.ok) throw new Error(check.reason);
  return { base64, info: check.info };
}

function streamOf(text: string): ReadableStream<Uint8Array> {
  return new Response(text).body as ReadableStream<Uint8Array>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SAM decode on a recorded real response (parts-a.jpg, 'round metal cam lock disc')", () => {
  it("decodes 4 cam locks with boxes, confidence and polygons inside their boxes", async () => {
    const result = await parseImageStream(readSseEvents(streamOf(fixtureText("sam-cam-lock.sse")))).finalResult;
    expect(result.outcome.status).toBe("completed");
    const objects = toObjects(result, 1024, 682);
    expect(objects).toHaveLength(4);
    for (const object of objects) {
      expect(object.confidence).toBeGreaterThan(0.9);
      const [left, top, right, bottom] = object.box;
      expect(right - left).toBeGreaterThan(80);
      expect(right - left).toBeLessThan(110);
      expect(object.polygons.length).toBeGreaterThanOrEqual(1);
      const outline = object.polygons[0] ?? [];
      expect(outline.length).toBeGreaterThanOrEqual(8);
      expect(outline.length).toBeLessThanOrEqual(64);
      for (const [x, y] of outline) {
        expect(x).toBeGreaterThanOrEqual(left - 1);
        expect(x).toBeLessThanOrEqual(right + 1);
        expect(y).toBeGreaterThanOrEqual(top - 1);
        expect(y).toBeLessThanOrEqual(bottom + 1);
      }
      // A disc fills about pi/4 of its box: the outline's area must say "round", not "box".
      let area = 0;
      outline.forEach(([x1, y1], i) => {
        const [x2, y2] = outline[(i + 1) % outline.length] ?? [0, 0];
        area += x1 * y2 - x2 * y1;
      });
      const fill = Math.abs(area / 2) / ((right - left) * (bottom - top));
      expect(fill).toBeGreaterThan(0.65);
      expect(fill).toBeLessThan(0.9);
    }
  });

  it("rescales to the JPEG when SAM's frame size differs", async () => {
    const result = await parseImageStream(readSseEvents(streamOf(fixtureText("sam-cam-lock.sse")))).finalResult;
    const native = toObjects(result, 1024, 682);
    const half = toObjects(result, 512, 341);
    expect(half[0]?.box[0]).toBeCloseTo((native[0]?.box[0] ?? 0) / 2, 0);
    expect(half[0]?.polygons[0]?.[0]?.[1]).toBeCloseTo((native[0]?.polygons[0]?.[0]?.[1] ?? 0) / 2, 0);
  });

  it("drops objects under the confidence floor", async () => {
    const result = await parseImageStream(readSseEvents(streamOf(fixtureText("sam-cam-lock.sse")))).finalResult;
    expect(toObjects(result, 1024, 682, 0.99)).toHaveLength(0);
  });
});

describe("segment()", () => {
  it("sends a Standard-tier, unstored SAM request and returns objects", async () => {
    const calls = mockFetch(() => sseResponse(fixtureText("sam-cam-lock.sse")));
    const seg = await segment(makeEnv(), snapshotOf("parts-a.jpg"), "round metal cam lock disc");
    expect(seg.objects).toHaveLength(4);
    expect(seg.width).toBe(1024);
    expect(calls[0]?.body).toMatchObject({ model: "sam-3.1", store: false, stream: true, metadata: { mask_encoding: "one_bit", include_confidence: "true" } });
  });

  it("returns no objects for an empty lane", async () => {
    mockFetch(() => sseResponse(SAM_EMPTY));
    const seg = await segment(makeEnv(), snapshotOf("parts-a.jpg"), "unicorn");
    expect(seg.objects).toEqual([]);
  });

  it("maps upstream HTTP errors to a 502 without the upstream body", async () => {
    mockFetch(() => new Response(JSON.stringify({ error: { code: "server_error", message: "internal detail xyz" } }), { status: 500 }));
    await expect(segment(makeEnv(), snapshotOf("parts-a.jpg"), "dowel")).rejects.toMatchObject({ status: 502, code: "upstream_error" });
  });

  it("maps an in-stream failure to a 502", async () => {
    const failed = 'data: {"type":"response.failed","response":{"error":{"message":"boom"}}}\n\ndata: [DONE]\n\n';
    mockFetch(() => sseResponse(failed));
    await expect(segment(makeEnv(), snapshotOf("parts-a.jpg"), "dowel")).rejects.toMatchObject({ status: 502 });
  });
});
