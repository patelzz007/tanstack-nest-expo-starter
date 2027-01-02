import { z } from "zod";

/** Everything that can go wrong with a request, as the API and the web proxy report it. */
export const ErrorCodeSchema = z.enum([
  "VALIDATION_FAILED",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "IDEMPOTENCY_KEY_REUSED",
  "PAYLOAD_TOO_LARGE",
  "UNSUPPORTED_MEDIA_TYPE",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

/** The HTTP status each error code is sent with. */
export const ERROR_STATUS: Readonly<Record<ErrorCode, number>> = {
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  IDEMPOTENCY_KEY_REUSED: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

/** Messages by the input field they are about, such as `body.title`. Empty unless validation failed. */
export const FieldErrorsSchema = z.record(z.string(), z.array(z.string()));
export type FieldErrors = z.infer<typeof FieldErrorsSchema>;

/** The longest name of a field a refusal names. */
const MAX_REFUSED_FIELD_LENGTH = 128;

/**
 * Why a change was refused, as a code a client can say in its reader's own language (#51), beside the message in
 * English: the rows it names could not be found, because its filter reads a column that cannot be filtered by
 * (`unreadable-match`, naming the field); or the row it names is gone (`row-gone`).
 */
export const ApiRefusalSchema = z.discriminatedUnion("code", [
  z.strictObject({ code: z.literal("unreadable-match"), field: z.string().min(1).max(MAX_REFUSED_FIELD_LENGTH) }),
  z.strictObject({ code: z.literal("row-gone") }),
]);
export type ApiRefusal = z.infer<typeof ApiRefusalSchema>;

export const ApiErrorSchema = z.object({
  code: ErrorCodeSchema,
  message: z.string(),
  fieldErrors: FieldErrorsSchema,
  /** Why a change was refused, when the API can say it as a code; the message says it in English. */
  refusal: ApiRefusalSchema.optional(),
  /** Finds this request in the API's log. */
  requestId: z.string(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

/** What every failed response looks like on the wire. */
export const ErrorEnvelopeSchema = z.object({ success: z.literal(false), error: ApiErrorSchema });
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;

/** Groups the problems a schema found by field, in the form `fieldErrors` carries. */
export function toFieldErrors(error: z.core.$ZodError): FieldErrors {
  const messages = new Map<string, string[]>();

  for (const issue of error.issues) {
    const field = z.core.toDotPath(issue.path);
    messages.set(field, [...(messages.get(field) ?? []), issue.message]);
  }

  return Object.fromEntries(messages);
}
