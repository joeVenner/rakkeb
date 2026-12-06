/**
 * POST /v1/segment: {image, prompt} -> SAM objects with outline polygons.
 */
import type { Env } from "../env";
import { HttpError } from "../lib/errors";
import { parseBody } from "../lib/http";
import { cleanPhrase } from "../marker";
import { segment } from "../sam";
import { SegmentRequestSchema } from "../schemas";

export async function handleSegment(request: Request, env: Env): Promise<Response> {
  const body = await parseBody(request, SegmentRequestSchema);
  const prompt = cleanPhrase(body.prompt);
  if (prompt === null) throw new HttpError(400, "invalid_request", "Prompt must be a short noun phrase.");
  const result = await segment(env, body.image, prompt, request.signal);
  return Response.json(result);
}
