/**
 * POST /v1/turn: one spoken turn. Streams SSE:
 *   ack   -> immediately, so the phone can play its acknowledgement;
 *   text  -> Muse answer deltas with point markers removed;
 *   point -> one per marker, SAM outlines for the phrase (runs in parallel with text);
 *   quiet -> the model judged the words were not meant for it: no text follows;
 *   done  -> timings and token usage;
 *   error -> generic code/message, then the stream closes.
 */
import type { Env } from "../env";
import { toHttpError, UpstreamError } from "../lib/errors";
import { parseBody } from "../lib/http";
import { toDataUrl } from "../lib/image";
import { SSE_HEADERS, SseWriter } from "../lib/sse";
import { PointMarkerFilter, QuietGate } from "../marker";
import { streamMuse, type MuseStreamResult } from "../meta";
import { buildTurnInput } from "../prompts";
import { segment } from "../sam";
import { resolveStep, type StepContext } from "../catalogue";
import { TurnRequestSchema, type TurnRequest } from "../schemas";

/**
 * Spoken answers are 1–3 sentences (~60 tokens), but reasoning tokens count against
 * this limit too and reach 400–550 even at `minimal` effort on open questions.
 */
const MAX_OUTPUT_TOKENS = 1500;

interface TurnTimings {
  firstTextMs: number | null;
  textDoneMs: number | null;
  pointMs: number[];
}

async function runTurn(env: Env, turn: TurnRequest, ctx: StepContext, sse: SseWriter, signal: AbortSignal, startedAt: number): Promise<void> {
  const timings: TurnTimings = { firstTextMs: null, textDoneMs: null, pointMs: [] };
  const result: MuseStreamResult = { usage: null, serviceTier: null };
  const filter = new PointMarkerFilter();
  // a turn the person marked as meant for the assistant is never silenced; a stray marker is still kept out of speech
  const gate = new QuietGate();
  const pointTasks: Promise<void>[] = [];
  const imageDataUrl = toDataUrl(turn.image.base64);

  const startPoint = (phrase: string): void => {
    pointTasks.push(
      segment(env, turn.image, phrase, signal)
        .then((seg) => {
          timings.pointMs.push(Date.now() - startedAt);
          sse.send("point", { phrase, width: seg.width, height: seg.height, objects: seg.objects, samMs: seg.ms });
        })
        .catch((err: unknown) => {
          // A failed highlight must not fail the spoken answer.
          const error = toHttpError(err);
          sse.send("point", { phrase, objects: [], error: error.code });
        }),
    );
  };
  const emit = (out: { text: string; markers: readonly string[] }): void => {
    out.markers.forEach(startPoint);
    if (out.text.length === 0) return;
    if (timings.firstTextMs === null) timings.firstTextMs = Date.now() - startedAt;
    sse.send("text", { delta: out.text });
  };

  const input = buildTurnInput({
    product: ctx.product, step: ctx.step, transcript: turn.transcript, history: turn.history, imageDataUrl, addressed: turn.addressed,
  });
  for await (const delta of streamMuse(env, { input, effort: "minimal", maxOutputTokens: MAX_OUTPUT_TOKENS }, result, signal)) {
    if (sse.closed) return;
    emit(filter.push(gate.push(delta)));
  }
  emit(filter.push(gate.flush()));
  emit(filter.flush());
  timings.textDoneMs = Date.now() - startedAt;
  if (gate.quiet && !turn.addressed) sse.send("quiet", {});
  // Cut off before any spoken text: nothing to say, so report it as a failure.
  else if (timings.firstTextMs === null && result.incompleteReason !== undefined) throw new UpstreamError("model", 200);
  await Promise.all(pointTasks);
  sse.send("done", {
    timings: { ...timings, totalMs: Date.now() - startedAt },
    usage: result.usage,
    serviceTier: result.serviceTier,
    truncated: result.incompleteReason !== undefined,
  });
}

/**
 * Validates the body (errors return JSON before any stream starts), then streams.
 * The Response is returned before the pipeline writes anything; the pipeline is
 * kept alive with waitUntil.
 */
export async function handleTurn(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const turn = await parseBody(request, TurnRequestSchema);
  const grounding = resolveStep(turn.productId, turn.stepIndex); // unknown ids 400 before any stream starts
  const startedAt = Date.now();
  const upstream = new AbortController();
  // Stop paying for a turn the phone has abandoned: either the request aborts or our writes fail.
  request.signal.addEventListener("abort", () => upstream.abort(), { once: true });
  const sse = new SseWriter(() => upstream.abort());
  sse.send("ack", { say: "Let me look.", ms: 0 });

  const pipeline = runTurn(env, turn, grounding, sse, upstream.signal, startedAt)
    .catch((err: unknown) => {
      const error = toHttpError(err);
      sse.send("error", { code: error.code, message: error.message });
    })
    .finally(() => {
      // Whatever ended the turn, stop any SAM call still running for it.
      upstream.abort();
      return sse.close();
    });
  ctx.waitUntil(pipeline);
  return new Response(sse.readable, { headers: SSE_HEADERS });
}
