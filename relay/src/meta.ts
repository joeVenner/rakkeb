/**
 * Meta Model API client (Responses API) for Muse Spark and SAM 3.1.
 *
 * Privacy rules enforced here rather than at call sites:
 * - only allow-listed Standard-tier models (never `-contributor`, which trains on inputs);
 * - `store: false` on every call, so Meta keeps no response object for us.
 */
import type { Env } from "./env";
import { HttpError, UpstreamError } from "./lib/errors";
import { readSseEvents, type UpstreamEvent } from "./lib/sse";

export const META_RESPONSES_URL = "https://api.meta.ai/v1/responses";
export const MUSE_MODEL = "muse-spark-1.3";
export const SAM_MODEL = "sam-3.1";

const ALLOWED_MODELS: ReadonlySet<string> = new Set([MUSE_MODEL, SAM_MODEL]);

/** Upstream budget per call; a stuck call must not hold the phone's single in-flight turn. */
const DEFAULT_TIMEOUT_MS = 20_000;

export type ReasoningEffort = "minimal" | "low" | "medium";

export type ContentPart =
  | { readonly type: "input_text"; readonly text: string }
  | { readonly type: "input_image"; readonly image_url: string }
  | { readonly type: "output_text"; readonly text: string };

export interface InputMessage {
  readonly type: "message";
  readonly role: "developer" | "user" | "assistant";
  readonly content: readonly ContentPart[];
}

export interface MuseUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly reasoningTokens: number;
  readonly cachedTokens: number;
}

/** Final state of a Muse stream, available after the text iterator ends. */
export interface MuseStreamResult {
  usage: MuseUsage | null;
  serviceTier: string | null;
  /** Set when Muse stopped early (e.g. "max_output_tokens"); the text so far is still valid. */
  incompleteReason?: string;
}

/**
 * Throws unless `model` is an allow-listed Standard-tier model.
 * @throws HttpError 500 (a programming error, never user-controlled)
 */
export function assertStandardModel(model: string): void {
  if (model.endsWith("-contributor") || !ALLOWED_MODELS.has(model)) {
    throw new HttpError(500, "internal_error", "Model not allowed.");
  }
}

function requireKey(env: Env): string {
  const key = env.META_API_KEY;
  if (key === undefined || key.length === 0) {
    throw new HttpError(503, "upstream_error", "The model service is not configured.");
  }
  return key;
}

/** Logs what is safe to log about a failed call: service, status and Meta's error code. */
async function logUpstreamFailure(service: string, response: Response): Promise<void> {
  let code = "unknown";
  try {
    const parsed: unknown = await response.json();
    const maybe = (parsed as { error?: { code?: unknown } } | null)?.error?.code;
    if (typeof maybe === "string") code = maybe.slice(0, 64);
  } catch {
    code = "non_json";
  }
  console.warn(`upstream ${service} failed`, { status: response.status, code });
}

/**
 * POSTs a streaming Responses request and returns the raw SSE Response.
 * @throws UpstreamError on non-2xx, timeout or network failure (no upstream body is kept)
 */
export async function postResponses(env: Env, body: Record<string, unknown> & { model: string }, signal?: AbortSignal, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Response> {
  assertStandardModel(body.model);
  const service = body.model === SAM_MODEL ? "segmentation" : "model";
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal === undefined ? timeout : AbortSignal.any([signal, timeout]);
  let response: Response;
  try {
    response = await fetch(META_RESPONSES_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireKey(env)}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({ ...body, stream: true, store: false }),
      signal: combined,
    });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const isTimeout = timeout.aborted;
    console.warn(`upstream ${service} fetch failed`, { timeout: isTimeout });
    throw new UpstreamError(service, 0, isTimeout);
  }
  if (!response.ok || response.body === null) {
    await logUpstreamFailure(service, response);
    throw new UpstreamError(service, response.status);
  }
  return response;
}

function toUsage(raw: unknown): MuseUsage | null {
  if (typeof raw !== "object" || raw === null) return null;
  const u = raw as {
    input_tokens?: number;
    output_tokens?: number;
    output_tokens_details?: { reasoning_tokens?: number };
    input_tokens_details?: { cached_tokens?: number };
  };
  return {
    inputTokens: u.input_tokens ?? 0,
    outputTokens: u.output_tokens ?? 0,
    reasoningTokens: u.output_tokens_details?.reasoning_tokens ?? 0,
    cachedTokens: u.input_tokens_details?.cached_tokens ?? 0,
  };
}

/** Throws a generic UpstreamError for terminal failure events inside a 200 stream. */
function assertNotFailed(event: UpstreamEvent, service: string, allowIncomplete = false): void {
  const isIncomplete = event.type === "response.incomplete" && !allowIncomplete;
  if (event.type === "response.failed" || event.type === "error" || isIncomplete) {
    console.warn(`upstream ${service} stream ended with ${event.type}`);
    throw new UpstreamError(service, 200);
  }
}

export interface MuseRequest {
  readonly input: readonly InputMessage[];
  readonly effort: ReasoningEffort;
  readonly maxOutputTokens?: number;
  /** Structured output (`text.format`), used by check-step. */
  readonly textFormat?: Record<string, unknown>;
}

/**
 * Streams Muse Spark text deltas. `result` is filled when the iterator finishes.
 * @throws UpstreamError on HTTP or in-stream failure
 */
export async function* streamMuse(env: Env, request: MuseRequest, result: MuseStreamResult, signal?: AbortSignal): AsyncGenerator<string> {
  const body: Record<string, unknown> & { model: string } = {
    model: MUSE_MODEL,
    reasoning: { effort: request.effort },
    input: request.input,
  };
  if (request.maxOutputTokens !== undefined) body.max_output_tokens = request.maxOutputTokens;
  if (request.textFormat !== undefined) body.text = { format: request.textFormat };
  const response = await postResponses(env, body, signal);
  for await (const event of readSseEvents(response.body as ReadableStream<Uint8Array>)) {
    // Reasoning tokens count against max_output_tokens, so a long think can end the
    // answer early; the caller decides whether partial text is usable.
    assertNotFailed(event, "model", true);
    if (event.type === "response.incomplete") {
      const details = (event.response as { incomplete_details?: { reason?: unknown } } | undefined)?.incomplete_details;
      result.incompleteReason = typeof details?.reason === "string" ? details.reason.slice(0, 40) : "unknown";
      console.warn("upstream model stream incomplete", { reason: result.incompleteReason });
      result.usage = toUsage((event.response as { usage?: unknown } | undefined)?.usage);
    } else if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      yield event.delta;
    } else if (event.type === "response.completed") {
      const completed = event.response as { usage?: unknown; service_tier?: unknown } | undefined;
      result.usage = toUsage(completed?.usage);
      result.serviceTier = typeof completed?.service_tier === "string" ? completed.service_tier : null;
    }
  }
}

/** Runs Muse to completion and returns the whole text. */
export async function completeMuse(env: Env, request: MuseRequest, signal?: AbortSignal): Promise<{ text: string; result: MuseStreamResult }> {
  const result: MuseStreamResult = { usage: null, serviceTier: null };
  let text = "";
  for await (const delta of streamMuse(env, request, result, signal)) text += delta;
  return { text, result };
}

/**
 * Starts a SAM 3.1 concept-prompt request and yields the raw upstream events, which
 * the official parser consumes as-is (it needs `item_id` / `output_index` lanes).
 */
export async function* streamSamEvents(env: Env, imageDataUrl: string, prompt: string, signal?: AbortSignal): AsyncGenerator<UpstreamEvent> {
  const response = await postResponses(
    env,
    {
      model: SAM_MODEL,
      // Strings, per Meta's docs. one_bit masks are several times smaller; we only need outlines.
      metadata: { include_confidence: "true", mask_encoding: "one_bit" },
      input: [
        {
          type: "message",
          role: "user",
          content: [
            { type: "input_text", text: prompt },
            { type: "input_image", image_url: imageDataUrl },
          ],
        },
      ],
    },
    signal,
  );
  for await (const event of readSseEvents(response.body as ReadableStream<Uint8Array>)) {
    assertNotFailed(event, "segmentation");
    yield event;
  }
}
