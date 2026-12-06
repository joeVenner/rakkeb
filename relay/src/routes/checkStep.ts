/**
 * POST /v1/check-step: is this step done right? Muse at `low` effort (a background
 * check, so accuracy beats latency), structured output validated with Zod.
 */
import type { Env } from "../env";
import { HttpError } from "../lib/errors";
import { parseBody } from "../lib/http";
import { toDataUrl } from "../lib/image";
import { completeMuse, type ContentPart } from "../meta";
import { CHECK_STEP_FORMAT, CHECK_STEP_INSTRUCTIONS, stepContext } from "../prompts";
import { resolveStep } from "../catalogue";
import { CheckStepRequestSchema, CheckStepVerdictSchema, type CheckStepVerdict } from "../schemas";

/** Parses Muse's JSON verdict; tolerates a fenced block, rejects anything off-schema. */
export function parseVerdict(text: string): CheckStepVerdict {
  const unfenced = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let json: unknown;
  try {
    json = JSON.parse(unfenced);
  } catch {
    throw new HttpError(502, "upstream_error", "The model returned an unreadable check.");
  }
  const parsed = CheckStepVerdictSchema.safeParse(json);
  if (!parsed.success) throw new HttpError(502, "upstream_error", "The model returned an unreadable check.");
  return parsed.data;
}

export async function handleCheckStep(request: Request, env: Env): Promise<Response> {
  const body = await parseBody(request, CheckStepRequestSchema);
  const { product, step } = resolveStep(body.productId, body.stepIndex);
  const startedAt = Date.now();
  const content: ContentPart[] = [
    { type: "input_text", text: "Photo of my work so far:" },
    { type: "input_image", image_url: toDataUrl(body.image.base64) },
  ];
  if (body.reference !== undefined) {
    content.push(
      { type: "input_text", text: "Reference render of the finished step (from the app, not my photo):" },
      { type: "input_image", image_url: toDataUrl(body.reference.base64) },
    );
  }
  const { text, result } = await completeMuse(
    env,
    {
      effort: "low",
      maxOutputTokens: 3000, // reasoning at `low` uses 300–450 tokens before the JSON
      textFormat: CHECK_STEP_FORMAT,
      input: [
        { type: "message", role: "developer", content: [{ type: "input_text", text: `${CHECK_STEP_INSTRUCTIONS}\n\n${stepContext(product, step)}` }] },
        { type: "message", role: "user", content },
      ],
    },
    request.signal,
  );
  const verdict = parseVerdict(text);
  return Response.json({ ...verdict, timings: { totalMs: Date.now() - startedAt }, usage: result.usage });
}
