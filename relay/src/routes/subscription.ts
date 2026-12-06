/**
 * POST /v1/subscription: the signed-in person's Pro plan.
 *
 * - `{transactionId}` after a purchase or restore: the relay asks Apple about it and links it to this account.
 * - `{}`: the plan as last seen, plus the live time used, without asking Apple.
 *
 * Answers `{active, productId, expiresAt, usedSeconds, capSeconds}`. Needs a production relay session but no
 * subscription (that is what it sets up). Staging and dev have no plans: the route does not exist there.
 */
import { denialToError, subscriptionService } from "../auth";
import { AccountStore } from "../auth/accounts";
import { requireProductionSession } from "../auth/production";
import type { Entitlement } from "../auth/types";
import type { Env } from "../env";
import { HttpError } from "../lib/errors";
import { parseBody } from "../lib/http";
import { SubscriptionRequestSchema } from "../schemas";

const MAX_SUBSCRIPTION_BODY_BYTES = 1024;

export interface SubscriptionDeps {
  readonly now?: () => number;
}

export async function handleSubscription(request: Request, env: Env, deps: SubscriptionDeps = {}): Promise<Response> {
  if (env.AUTH_MODE === "dev" || env.AUTH_MODE === "staging") throw new HttpError(404, "not_found", "No such endpoint.");
  if (request.method !== "POST") throw new HttpError(405, "method_not_allowed", "Use POST.");
  const now = (deps.now ?? Date.now)();
  const session = await requireProductionSession(request, env.SESSION_SECRET, env.RATE_LIMITER, now);
  if (!session.ok) throw denialToError(session.denial, request.headers.has("authorization"));
  const service = subscriptionService(env);
  if (service === null || env.USAGE_DB === undefined) throw denialToError({ reason: "not_configured" }, true);
  const userId = session.value;
  const body = await parseBody(request, SubscriptionRequestSchema, MAX_SUBSCRIPTION_BODY_BYTES);
  // Linking calls Apple: also limited per IP (the sign-in limiter), so many free Apple accounts on one machine
  // cannot spend the shared App Store API quota.
  if (body.transactionId !== undefined) {
    const ip = request.headers.get("cf-connecting-ip");
    if (ip === null || env.SESSION_LIMITER === undefined) throw denialToError({ reason: "not_configured" }, true);
    if (!(await env.SESSION_LIMITER.limit({ key: ip })).success) throw denialToError({ reason: "rate_limited" }, true);
  }

  let entitlement: Entitlement | null;
  if (body.transactionId === undefined) {
    entitlement = await service.current(userId);
  } else {
    const outcome = await service.link(userId, body.transactionId);
    if (!outcome.ok) {
      switch (outcome.reason) {
        case "other_account":
          throw new HttpError(409, "conflict", "This purchase belongs to another Apple account.");
        case "not_found":
          throw new HttpError(404, "not_found", "The App Store does not know this purchase.");
        case "unavailable":
          throw new HttpError(503, "upstream_error", "The App Store is not answering. Try again.");
        case "not_configured":
          throw denialToError({ reason: "not_configured" }, true);
      }
    }
    entitlement = outcome.entitlement;
  }

  const usedSeconds = entitlement === null ? 0 : await new AccountStore(env.USAGE_DB).usedSeconds(userId, entitlement.periodStart);
  return Response.json(
    {
      active: entitlement !== null,
      productId: entitlement?.productId ?? null,
      expiresAt: entitlement?.expiresAt ?? null,
      usedSeconds,
      capSeconds: entitlement?.capSeconds ?? 0,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
