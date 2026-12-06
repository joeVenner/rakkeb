/**
 * Error types and JSON error responses. Messages are written by us; upstream
 * bodies and keys never reach the client.
 */

export type ErrorCode =
  | "invalid_request"
  | "payload_too_large"
  | "unauthorized"
  | "forbidden"
  | "conflict"
  | "quota_exceeded"
  | "rate_limited"
  | "service_disabled"
  | "not_found"
  | "method_not_allowed"
  | "upstream_error"
  | "upstream_timeout"
  | "tts_unavailable"
  | "not_implemented"
  | "internal_error";

/** An error that maps to one HTTP status and a client-safe message. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: readonly string[];

  constructor(status: number, code: ErrorCode, message: string, details: readonly string[] = []) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Raised when a Meta or Deepgram call fails; carries only the status for logs. */
export class UpstreamError extends HttpError {
  readonly service: string;
  readonly upstreamStatus: number;

  constructor(service: string, upstreamStatus: number, isTimeout = false) {
    super(
      isTimeout ? 504 : 502,
      isTimeout ? "upstream_timeout" : "upstream_error",
      isTimeout ? `The ${service} service took too long.` : `The ${service} service failed.`,
    );
    this.name = "UpstreamError";
    this.service = service;
    this.upstreamStatus = upstreamStatus;
  }
}

/** Builds the JSON body every non-streaming error uses. */
export function errorResponse(error: HttpError): Response {
  const body: { error: { code: ErrorCode; message: string; details?: readonly string[] } } = {
    error: { code: error.code, message: error.message },
  };
  if (error.details.length > 0) body.error.details = error.details;
  return Response.json(body, { status: error.status });
}

/**
 * Converts anything thrown into an HttpError. Unknown errors become a generic 500;
 * the original is logged (message only) so no key or upstream body can be echoed.
 */
export function toHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  if (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return new UpstreamError("model", 0, true);
  }
  console.error("unhandled error", err instanceof Error ? err.name : typeof err);
  return new HttpError(500, "internal_error", "Something went wrong.");
}
