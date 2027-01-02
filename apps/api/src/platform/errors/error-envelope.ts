import { HttpException } from "@nestjs/common";
import { ERROR_STATUS, type ErrorCode, ErrorCodeSchema, type ErrorEnvelope } from "@repo/contracts";
import { GridRefusal } from "@repo/grid-engine";

import { ApiException } from "./api-exception.js";

const FIRST_SERVER_ERROR_STATUS = 500;

/**
 * What the caller reads when Nest or a library raised the error. Their own messages are not passed on, because they
 * quote the request or name internals.
 */
const PUBLIC_MESSAGES: Readonly<Record<ErrorCode, string>> = {
  VALIDATION_FAILED: "The request is not valid",
  UNAUTHENTICATED: "Sign in to continue",
  FORBIDDEN: "You are not allowed to do this",
  NOT_FOUND: "Not found",
  CONFLICT: "The request conflicts with the current state",
  IDEMPOTENCY_KEY_REUSED: "This idempotency key was used for a different request",
  PAYLOAD_TOO_LARGE: "The request is too large",
  UNSUPPORTED_MEDIA_TYPE: "This content type is not supported",
  RATE_LIMITED: "Too many requests. Try again later",
  INTERNAL_ERROR: "Something went wrong",
  SERVICE_UNAVAILABLE: "The service is not available. Try again later",
};

/** The code for a status that Nest or a library chose. A client error without a code of its own is a bad request. */
function codeForStatus(status: number): ErrorCode {
  const exact = ErrorCodeSchema.options.find((code): boolean => ERROR_STATUS[code] === status);

  return exact ?? (status < FIRST_SERVER_ERROR_STATUS ? "VALIDATION_FAILED" : "INTERNAL_ERROR");
}

/** Turns anything that was thrown into a failure that is safe to send. */
export function toApiException(error: Error): ApiException {
  if (error instanceof ApiException) return error;
  // A grid request the engine refused is invalid input, sent with its field errors.
  if (error instanceof GridRefusal) return new ApiException(error.code, error.message, error.fieldErrors, error.refusal);

  const code = error instanceof HttpException ? codeForStatus(error.getStatus()) : "INTERNAL_ERROR";
  return new ApiException(code, PUBLIC_MESSAGES[code]);
}

/** The body of a failed response. */
export function toErrorEnvelope({ code, message, fieldErrors, refusal }: ApiException, requestId: string): ErrorEnvelope {
  return { success: false, error: { code, message, fieldErrors, requestId, ...(refusal === null ? {} : { refusal }) } };
}

/** Whether the API is at fault, so that the error belongs in the log with its stack. */
export function isServerFault({ code }: ApiException): boolean {
  return ERROR_STATUS[code] >= FIRST_SERVER_ERROR_STATUS;
}
