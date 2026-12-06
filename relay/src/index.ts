/**
 * Rakkeb Pro relay. Holds the model keys, checks the caller, validates input, and
 * streams Meta / Deepgram output back. Stores no session content; production keeps
 * only account ids, plan dates and usage counters in D1.
 */
import { requirePrincipal } from "./auth";
import type { Env } from "./env";
import { errorResponse, HttpError, toHttpError } from "./lib/errors";
import { handleCheckStep } from "./routes/checkStep";
import { handlePartsCheck } from "./routes/partsCheck";
import { handleSegment } from "./routes/segment";
import { handleSession } from "./routes/session";
import { handleSubscription } from "./routes/subscription";
import { handleTts } from "./routes/tts";
import { handleTurn } from "./routes/turn";

type Handler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

const ROUTES: Readonly<Record<string, Handler>> = {
  "/v1/turn": handleTurn,
  "/v1/segment": handleSegment,
  "/v1/parts-check": handlePartsCheck,
  "/v1/check-step": handleCheckStep,
  "/v1/tts": handleTts,
};

/**
 * Reads the kill switch. Anything but unset, "", "false" or "0" pauses the relay, so a mistyped value at the
 * moment it is needed ("TRUE", "1", "true\n") still pauses rather than leaving the paid APIs open.
 */
export function isDisabled(flag: string | undefined): boolean {
  const value = (flag ?? "").trim().toLowerCase();
  return value !== "" && value !== "false" && value !== "0";
}

/** Routes, authenticates and converts every failure into a client-safe JSON error. */
export async function handleRequest(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  try {
    const { pathname } = new URL(request.url);
    if (pathname === "/health" && request.method === "GET") return Response.json({ ok: true });
    // Kill switch first: nothing below, sign-in included, runs while it is on.
    if (isDisabled(env.DISABLED)) throw new HttpError(503, "service_disabled", "The assistant is paused.");
    // The only route without a relay session: it is where the session comes from.
    if (pathname === "/v1/session") return await handleSession(request, env);
    // Signed in, but needs no subscription: it is where one gets linked.
    if (pathname === "/v1/subscription") return await handleSubscription(request, env);
    const handler = ROUTES[pathname];
    if (handler === undefined) throw new HttpError(404, "not_found", "No such endpoint.");
    if (request.method !== "POST") throw new HttpError(405, "method_not_allowed", "Use POST.");
    await requirePrincipal(request, env);
    return await handler(request, env, ctx);
  } catch (err) {
    return errorResponse(toHttpError(err));
  }
}

export default {
  fetch: handleRequest,
} satisfies ExportedHandler<Env>;
