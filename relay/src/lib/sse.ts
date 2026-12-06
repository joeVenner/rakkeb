/**
 * Server-sent events: reading the Meta upstream stream and writing ours.
 */

/** One upstream Responses API event; `type` is always present on Meta's stream. */
export interface UpstreamEvent {
  readonly type: string;
  readonly [key: string]: unknown;
}

function isUpstreamEvent(value: unknown): value is UpstreamEvent {
  return typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string";
}

/**
 * Parses an SSE body into JSON events, ending at `[DONE]` or end of stream.
 * Lines that are not JSON objects with a `type` are skipped (Meta sends none today).
 */
export async function* readSseEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<UpstreamEvent> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let dataLines: string[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        const line = buffer.slice(0, newline).replace(/\r$/, "");
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
        if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
          continue;
        }
        if (line !== "" || dataLines.length === 0) continue;
        const payload = dataLines.join("\n");
        dataLines = [];
        if (payload === "[DONE]") return;
        const event = safeJson(payload);
        if (isUpstreamEvent(event)) yield event;
      }
    }
    if (dataLines.length > 0) {
      const event = safeJson(dataLines.join("\n"));
      if (isUpstreamEvent(event)) yield event;
    }
  } finally {
    reader.releaseLock();
  }
}

function safeJson(payload: string): unknown {
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

/** Events the relay sends to the phone on /v1/turn. */
export type ClientEventName = "ack" | "text" | "point" | "quiet" | "done" | "error";

/**
 * Writes SSE frames to the client. Writes are chained, not awaited by callers, so
 * the Response can be returned before anything is consumed (awaiting a write on an
 * unread TransformStream would stall the Worker).
 */
export class SseWriter {
  readonly readable: ReadableStream<Uint8Array>;
  readonly #writer: WritableStreamDefaultWriter<Uint8Array>;
  readonly #encoder = new TextEncoder();
  #chain: Promise<void> = Promise.resolve();
  #closed = false;
  readonly #onClientGone: () => void;

  /** @param onClientGone called once if a write fails because the phone went away. */
  constructor(onClientGone: () => void = () => undefined) {
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    this.readable = readable;
    this.#writer = writable.getWriter();
    this.#onClientGone = onClientGone;
  }

  /** True once the stream is closed or the client has gone. */
  get closed(): boolean {
    return this.#closed;
  }

  /** Queues one event; never throws. */
  send(event: ClientEventName, data: unknown): void {
    if (this.#closed) return;
    const frame = this.#encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    this.#chain = this.#chain
      .then(() => this.#writer.write(frame))
      .catch(() => {
        // The phone cancelled (a stale turn). Stop writing and let the caller abort upstream work.
        if (!this.#closed) {
          this.#closed = true;
          this.#onClientGone();
        }
      });
  }

  /** Flushes queued events and closes the stream. */
  async close(): Promise<void> {
    await this.#chain;
    if (this.#closed) return;
    this.#closed = true;
    await this.#writer.close().catch(() => undefined);
  }
}

export const SSE_HEADERS: HeadersInit = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Accel-Buffering": "no",
};
