/**
 * POST /v1/parts-check: count each part kind in one photo with SAM (one concept
 * prompt per kind, all in parallel), then a short Muse sentence when something is off.
 */
import type { Env } from "../env";
import { toHttpError } from "../lib/errors";
import { parseBody } from "../lib/http";
import { cleanPhrase } from "../marker";
import { completeMuse } from "../meta";
import { PARTS_SUMMARY_INSTRUCTIONS } from "../prompts";
import { segment, type SegmentedObject } from "../sam";
import { resolveStep } from "../catalogue";
import { HttpError } from "../lib/errors";
import { PartsCheckRequestSchema, type Part } from "../schemas";

/** At most this many part kinds per check: one SAM call each, so this bounds a request's upstream spend. */
const MAX_PART_KINDS = 8;

/** At most this many SAM calls at once per request: bounds fan-out and upstream spend. */
const SAM_CONCURRENCY = 4;

/** Runs `task` over `items` with at most `limit` in flight; results keep input order. */
export async function mapSettledLimited<T, R>(items: readonly T[], limit: number, task: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array<PromiseSettledResult<R>>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next;
      next += 1;
      try {
        results[index] = { status: "fulfilled", value: await task(items[index] as T) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export type PartStatus = "ok" | "missing" | "extra" | "unknown";

export interface PartCount {
  readonly id: string;
  readonly name: string;
  readonly prompt: string;
  readonly expected: number;
  /** Null when SAM failed for this part. */
  readonly found: number | null;
  readonly status: PartStatus;
  readonly objects: readonly SegmentedObject[];
}

/** Pure: expected vs found -> status. */
export function partStatus(expected: number, found: number | null): PartStatus {
  if (found === null) return "unknown";
  if (found < expected) return "missing";
  if (found > expected) return "extra";
  return "ok";
}

function samPromptFor(part: Part): string {
  return cleanPhrase(part.samPrompt ?? part.name) ?? part.name.toLowerCase();
}

/** Deterministic sentence used when all is well or the summary call fails. */
export function fallbackSummary(counts: readonly PartCount[]): string {
  const missing = counts.filter((c) => c.status === "missing");
  const unknown = counts.filter((c) => c.status === "unknown");
  if (missing.length === 0 && unknown.length === 0) return "Everything for this step seems to be here.";
  const parts = missing.map((c) => `${(c.expected - (c.found ?? 0)).toString()} ${c.name}`);
  const lead = parts.length > 0 ? `I may be missing ${parts.join(", ")}.` : "I could not count every part.";
  return `${lead} Spread the parts out so the camera sees each one.`;
}

export async function handlePartsCheck(request: Request, env: Env): Promise<Response> {
  const body = await parseBody(request, PartsCheckRequestSchema);
  const parts = resolveStep(body.productId, body.stepIndex).step.parts.filter((p) => p.count > 0).slice(0, MAX_PART_KINDS);
  if (parts.length === 0) throw new HttpError(400, "invalid_request", "This step has no parts to check.");
  const startedAt = Date.now();
  const settled = await mapSettledLimited(parts, SAM_CONCURRENCY, (part) => segment(env, body.image, samPromptFor(part), request.signal));
  const samMs = Date.now() - startedAt;

  const counts: PartCount[] = parts.map((part, i) => {
    const outcome = settled[i];
    const objects = outcome?.status === "fulfilled" ? outcome.value.objects : [];
    const found = outcome?.status === "fulfilled" ? objects.length : null;
    if (outcome?.status === "rejected") console.warn("parts-check segment failed", toHttpError(outcome.reason).code);
    return { id: part.id, name: part.name, prompt: samPromptFor(part), expected: part.count, found, status: partStatus(part.count, found), objects };
  });

  let say = fallbackSummary(counts);
  const needsSummary = counts.some((c) => c.status !== "ok");
  if (needsSummary) {
    const table = counts.map((c) => `- ${c.name}: needs ${c.expected.toString()}, detected ${c.found === null ? "unknown" : c.found.toString()}`).join("\n");
    try {
      const { text } = await completeMuse(
        env,
        {
          effort: "minimal",
          maxOutputTokens: 300,
          input: [
            { type: "message", role: "developer", content: [{ type: "input_text", text: PARTS_SUMMARY_INSTRUCTIONS }] },
            { type: "message", role: "user", content: [{ type: "input_text", text: table }] },
          ],
        },
        request.signal,
      );
      if (text.trim().length > 0) say = text.trim();
    } catch (err) {
      // The counts are the product here; a failed sentence falls back to our own wording.
      console.warn("parts-check summary failed", toHttpError(err).code);
    }
  }
  return Response.json({ parts: counts, say, timings: { samMs, totalMs: Date.now() - startedAt } });
}
