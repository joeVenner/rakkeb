/**
 * Test helpers: fixtures, a routing fetch mock and an SSE reader for our responses.
 * Dummy credentials only; no test touches the network.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";
import type { Env } from "../src/env";

export const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
export const DUMMY_META_KEY = "meta-test-0000000000000000";
export const DUMMY_DEEPGRAM_KEY = "dg-test-0000000000000000";
export const DEV_TOKEN = "dev-token-test-1234567890";

export function fixtureText(name: string): string {
  return readFileSync(join(FIXTURES, name), "utf8");
}

export function fixtureBase64(name: string): string {
  return readFileSync(join(FIXTURES, name)).toString("base64");
}

export function makeEnv(overrides: Partial<Env> = {}): Env {
  return { META_API_KEY: DUMMY_META_KEY, DEEPGRAM_API_KEY: DUMMY_DEEPGRAM_KEY, DEV_TOKEN, AUTH_MODE: "dev", ...overrides };
}

export interface TestCtx extends ExecutionContext {
  readonly pending: Promise<unknown>[];
}

export function makeCtx(): TestCtx {
  const pending: Promise<unknown>[] = [];
  return {
    pending,
    waitUntil: (p: Promise<unknown>) => {
      pending.push(p);
    },
    passThroughOnException: () => undefined,
    props: {},
  } as unknown as TestCtx;
}

export function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`http://127.0.0.1:8787${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${DEV_TOKEN}`, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

export function sseResponse(text: string, status = 200): Response {
  return new Response(text, { status, headers: { "Content-Type": "text/event-stream" } });
}

/** Synthesises a Meta Responses SSE body that streams `deltas` as output text. */
export function museSse(deltas: readonly string[], usage = { input_tokens: 900, output_tokens: 40 }): string {
  const lane = { item_id: "msg_test", output_index: 0, content_index: 0 };
  const events: object[] = [
    { type: "response.created", response: { status: "in_progress" } },
    { type: "response.output_item.added", output_index: 0, item: { id: "msg_test", type: "message", role: "assistant", content: [] } },
    { type: "response.content_part.added", ...lane, part: { type: "output_text", text: "" } },
    ...deltas.map((delta) => ({ type: "response.output_text.delta", ...lane, delta, logprobs: [] })),
    { type: "response.output_text.done", ...lane, text: deltas.join(""), logprobs: [] },
    { type: "response.completed", response: { status: "completed", service_tier: "default", usage } },
  ];
  return events.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
}

/** A SAM stream with no matches (empty lane), as Meta documents for zero objects. */
export const SAM_EMPTY = museSse([]);

export interface RecordedCall {
  readonly url: string;
  readonly body: Record<string, unknown>;
  readonly headers: Headers;
}

export type MockRoute = (call: RecordedCall) => Response | Promise<Response>;

/** Replaces global fetch; `route` decides the response per call. Returns the call log. */
export function mockFetch(route: MockRoute): RecordedCall[] {
  const calls: RecordedCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const raw = typeof init?.body === "string" ? init.body : "{}";
      const call: RecordedCall = { url, body: JSON.parse(raw) as Record<string, unknown>, headers: new Headers(init?.headers) };
      calls.push(call);
      return route(call);
    }),
  );
  return calls;
}

/** The text prompt of a Meta call (SAM concept prompt or last user text). */
export function promptOf(call: RecordedCall): string {
  const input = call.body.input as { content: { type: string; text?: string }[] }[];
  const last = input[input.length - 1];
  return last?.content.find((c) => c.type === "input_text")?.text ?? "";
}

export interface ClientEvent {
  readonly event: string;
  readonly data: Record<string, unknown>;
}

/** Reads our SSE response fully into events. */
export async function readClientEvents(response: Response): Promise<ClientEvent[]> {
  const text = await response.text();
  return text
    .split("\n\n")
    .filter((block) => block.trim().length > 0)
    .map((block) => {
      const event = /^event: (.+)$/m.exec(block)?.[1] ?? "";
      const data = /^data: (.+)$/m.exec(block)?.[1] ?? "{}";
      return { event, data: JSON.parse(data) as Record<string, unknown> };
    });
}

/** Real catalogue steps (src/generated/catalogue.json): TORALD step 4 has a side and 5 connector screws. */
export const TORALD_SIDE = { productId: "torald", stepIndex: 3 } as const;
/** LACK step 3: 4 double-ended screws, one part kind. */
export const LACK_SCREWS = { productId: "lack", stepIndex: 2 } as const;
