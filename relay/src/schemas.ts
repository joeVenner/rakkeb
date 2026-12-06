/**
 * Request schemas. Every endpoint parses its body here before any upstream call,
 * so size limits bound both our cost and the prompt-injection surface.
 */
import { z } from "zod";
import { checkJpeg, MAX_IMAGE_BASE64_CHARS, stripDataUrl, type JpegInfo } from "./lib/image";

export interface Snapshot {
  readonly base64: string;
  readonly info: JpegInfo;
}

/** A base64 JPEG (optionally a data URL), longest side at most 1024 px. */
export const ImageSchema = z
  .string()
  .min(16, "image is empty")
  .max(MAX_IMAGE_BASE64_CHARS, "image is too large")
  .transform((value, ctx): Snapshot => {
    const base64 = stripDataUrl(value);
    const check = checkJpeg(base64);
    if (!check.ok) {
      ctx.addIssue({ code: "custom", message: check.reason });
      return z.NEVER;
    }
    return { base64, info: check.info };
  });

const shortText = (max: number) => z.string().trim().min(1).max(max);

export const PartSchema = z.strictObject({
  id: shortText(32),
  name: shortText(80),
  count: z.number().int().min(0).max(200),
  /** Optional noun phrase for SAM when `name` is a catalogue label, e.g. "wooden dowel". */
  samPrompt: shortText(60).optional(),
});
export type Part = z.infer<typeof PartSchema>;

export const StepSchema = z.strictObject({
  index: z.number().int().min(0).max(200),
  title: shortText(160),
  body: z.string().trim().max(2000).default(""),
  parts: z.array(PartSchema).max(24).default([]),
});
export type Step = z.infer<typeof StepSchema>;

export const ProductSchema = z.strictObject({
  id: shortText(64),
  name: shortText(120),
});
export type Product = z.infer<typeof ProductSchema>;

export const HistoryTurnSchema = z.strictObject({
  role: z.enum(["user", "assistant"]),
  text: shortText(1000),
});
export type HistoryTurn = z.infer<typeof HistoryTurnSchema>;

/** Which step the user is on: ids only; the text comes from our bundled catalogue (catalogue.ts). */
const stepRef = {
  productId: z.string().regex(/^[a-z0-9-]{1,64}$/, "invalid product id"),
  stepIndex: z.number().int().min(0).max(200),
};

export const TurnRequestSchema = z.strictObject({
  ...stepRef,
  transcript: shortText(1000),
  image: ImageSchema,
  history: z.array(HistoryTurnSchema).max(8).default([]),
  /** The person said it was meant for the assistant (tapped "send anyway"): the model may not stay quiet. */
  addressed: z.boolean().default(false),
});
export type TurnRequest = z.infer<typeof TurnRequestSchema>;

export const SegmentRequestSchema = z.strictObject({
  image: ImageSchema,
  prompt: shortText(60),
});
export type SegmentRequest = z.infer<typeof SegmentRequestSchema>;

export const PartsCheckRequestSchema = z.strictObject({
  ...stepRef,
  image: ImageSchema,
});
export type PartsCheckRequest = z.infer<typeof PartsCheckRequestSchema>;

export const CheckStepRequestSchema = z.strictObject({
  ...stepRef,
  image: ImageSchema,
  reference: ImageSchema.optional(),
});
export type CheckStepRequest = z.infer<typeof CheckStepRequestSchema>;

/** Aura-2 REST accepts up to 2000 characters; we keep turns to a few sentences. */
export const TtsRequestSchema = z.strictObject({
  text: shortText(1000),
});
export type TtsRequest = z.infer<typeof TtsRequestSchema>;

/** What check-step expects back from Muse (structured output), validated before use. */
export const CheckStepVerdictSchema = z.object({
  ok: z.boolean(),
  issues: z.array(z.string().max(300)).max(5),
  say: z.string().max(400),
});
export type CheckStepVerdict = z.infer<typeof CheckStepVerdictSchema>;

/** POST /v1/session: a Sign in with Apple identity token plus the raw nonce whose SHA-256 it carries. */
export const SessionRequestSchema = z
  .object({
    identityToken: z.string().min(1).max(8192),
    nonce: z.string().regex(/^[A-Za-z0-9._-]{16,128}$/),
  })
  .strict();

/** POST /v1/subscription: an App Store transaction id to link, or nothing to read the plan. */
export const SubscriptionRequestSchema = z
  .object({
    transactionId: z.string().regex(/^[0-9]{1,32}$/, "invalid transaction id").optional(),
  })
  .strict();
