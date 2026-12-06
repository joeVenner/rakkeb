/**
 * SAM 3.1 segmentation: one concept prompt -> objects with box, confidence and
 * outline polygons in the source JPEG's pixel coordinates.
 *
 * Wire parsing and mask decoding use Meta's official `@meta-sam/parser`
 * (`parseImageStream`, `decodeMaskToRaster`); we do not re-implement the base85 codec.
 */
import { decodeMaskToRaster, parseImageStream, recordsOfKind } from "@meta-sam/parser";
import type { Env } from "./env";
import { HttpError, UpstreamError } from "./lib/errors";
import { toDataUrl } from "./lib/image";
import { rasterToPolygons, type Placement, type Point } from "./lib/polygon";
import type { UpstreamEvent } from "./lib/sse";
import { streamSamEvents } from "./meta";
import type { Snapshot } from "./schemas";

/** Objects below this confidence are dropped; tuned on the fixtures (see test/live-probe). */
export const MIN_OBJECT_CONFIDENCE = 0.4;
/** Only the most confident objects are decoded, bounding Worker CPU per response. */
export const MAX_OBJECTS = 16;

export interface SegmentedObject {
  readonly id: string;
  readonly confidence: number | null;
  /** [left, top, right, bottom] in source pixels. */
  readonly box: readonly [number, number, number, number];
  readonly polygons: Point[][];
}

export interface Segmentation {
  readonly prompt: string;
  readonly width: number;
  readonly height: number;
  readonly objects: SegmentedObject[];
  readonly ms: number;
}

const FRAME_SIZE = /;w=(\d+);h=(\d+)/;

/** Decodes one mask with Meta's decoder and outlines it; a malformed mask yields no polygons, the box still stands. */
function outline(mask: Parameters<typeof decodeMaskToRaster>[0], placement: Placement): Point[][] {
  try {
    const raster = { data: decodeMaskToRaster(mask), width: mask.width, height: mask.height };
    return rasterToPolygons(raster, placement);
  } catch (err) {
    console.warn("mask decode failed", err instanceof Error ? err.name : typeof err);
    return [];
  }
}

/**
 * Turns parsed SAM output into objects. Exported for tests on recorded responses.
 * `imageWidth`/`imageHeight` are the JPEG's real size; if SAM reports a different
 * frame size (`w`, `h` on the wire) coordinates are rescaled to the JPEG.
 */
export function toObjects(
  result: { readonly rawOutput: string; readonly records: Parameters<typeof recordsOfKind>[0] },
  imageWidth: number,
  imageHeight: number,
  minConfidence = MIN_OBJECT_CONFIDENCE,
): SegmentedObject[] {
  const frame = FRAME_SIZE.exec(result.rawOutput);
  const frameW = frame ? Number(frame[1]) : imageWidth;
  const frameH = frame ? Number(frame[2]) : imageHeight;
  const scaleX = frameW > 0 ? imageWidth / frameW : 1;
  const scaleY = frameH > 0 ? imageHeight / frameH : 1;
  const round = (v: number): number => Math.round(v * 10) / 10;

  const masks = recordsOfKind(result.records, "mask")
    .filter((m) => (m.confidence ?? 1) >= minConfidence)
    .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))
    .slice(0, MAX_OBJECTS);
  const objects: SegmentedObject[] = [];
  for (const mask of masks) {
    const confidence = mask.confidence ?? null;
    const { left, top, right, bottom } = mask.bounds;
    // Raster size comes from upstream; never trace one larger than the frame (+1 for inclusive boxes).
    const isRasterSane = mask.mask.width <= frameW + 1 && mask.mask.height <= frameH + 1;
    const polygons = isRasterSane ? outline(mask.mask, { left, top, right, bottom, scaleX, scaleY }) : [];
    objects.push({
      id: mask.objectId,
      confidence,
      box: [round(left * scaleX), round(top * scaleY), round(right * scaleX), round(bottom * scaleY)],
      polygons,
    });
  }
  return objects.sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));
}

/** Unwraps the parser's source errors so our UpstreamError (status only) is what surfaces. */
function toSegmentationError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  const cause = (err as { cause?: unknown } | null)?.cause;
  if (cause instanceof HttpError) return cause;
  if (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return new UpstreamError("segmentation", 0, true);
  }
  console.warn("segmentation parse failed", err instanceof Error ? err.name : typeof err);
  return new UpstreamError("segmentation", 200);
}

/**
 * Runs SAM 3.1 on a snapshot with one concept prompt.
 * @throws HttpError / UpstreamError on upstream or parse failure
 */
export async function segment(env: Env, snapshot: Snapshot, prompt: string, signal?: AbortSignal): Promise<Segmentation> {
  const started = Date.now();
  try {
    const events: AsyncIterable<UpstreamEvent> = streamSamEvents(env, toDataUrl(snapshot.base64), prompt, signal);
    const result = await parseImageStream(events).finalResult;
    if (result.outcome.status !== "completed") throw new UpstreamError("segmentation", 200);
    return {
      prompt,
      width: snapshot.info.width,
      height: snapshot.info.height,
      objects: toObjects(result, snapshot.info.width, snapshot.info.height),
      ms: Date.now() - started,
    };
  } catch (err) {
    throw toSegmentationError(err);
  }
}
