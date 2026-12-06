/**
 * Request-body parsing with a hard byte cap, then Zod validation.
 */
import type { z } from "zod";
import { HttpError } from "./errors";

/** Two snapshots (check-step) plus text fit well under this. */
export const MAX_BODY_BYTES = 4_500_000;

async function readCapped(request: Request, maxBytes: number): Promise<string> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new HttpError(413, "payload_too_large", "Request body is too large.");
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    // Content-Length can be absent (chunked), so the cap is enforced while reading too.
    if (total > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "payload_too_large", "Request body is too large.");
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

/**
 * Reads a JSON body and validates it.
 * @throws HttpError 400 with field-level details on invalid JSON or schema mismatch, 413 when too large.
 */
export async function parseBody<S extends z.ZodType>(request: Request, schema: S, maxBytes = MAX_BODY_BYTES): Promise<z.output<S>> {
  const raw = await readCapped(request, maxBytes);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "invalid_request", "Body must be JSON.");
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const details = result.error.issues.slice(0, 10).map((issue) => `${issue.path.join(".") || "(body)"}: ${issue.message}`);
    throw new HttpError(400, "invalid_request", "Request did not match the schema.", details);
  }
  return result.data;
}
