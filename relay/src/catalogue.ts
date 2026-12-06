/**
 * Our own step data, bundled with the worker (plan §11 M2): the app sends a product id and a step index, and the
 * prompt is grounded in this copy instead of text the client wrote. Generated from demo/src by
 * `npm run catalogue` (demo/tools/export-catalogue.mjs --relay), git-ignored, validated once at load.
 */
import { z } from "zod";
import raw from "./generated/catalogue.json";
import { HttpError } from "./lib/errors";
import { PartSchema, type Product, type Step } from "./schemas";

const CatalogueSchema = z.strictObject({
  version: z.literal(1),
  products: z.record(
    z.string().regex(/^[a-z0-9-]{1,64}$/),
    z.strictObject({
      name: z.string().min(1).max(120),
      steps: z
        .array(z.strictObject({ title: z.string().min(1).max(160), body: z.string().max(2000), parts: z.array(PartSchema).max(24) }))
        .min(1)
        .max(200),
    }),
  ),
});

/** Throws at worker start if the generated file is malformed, so a bad build never serves. */
const CATALOGUE = CatalogueSchema.parse(raw);

export interface StepContext {
  readonly product: Product;
  readonly step: Step;
}

/** Our product and step for the ids the app sent; 400 when either is unknown. */
export function resolveStep(productId: string, stepIndex: number): StepContext {
  const product = Object.hasOwn(CATALOGUE.products, productId) ? CATALOGUE.products[productId] : undefined;
  const step = product?.steps[stepIndex];
  if (product === undefined || step === undefined) throw new HttpError(400, "invalid_request", "Unknown product or step.");
  return { product: { id: productId, name: product.name }, step: { index: stepIndex, title: step.title, body: step.body, parts: step.parts } };
}
