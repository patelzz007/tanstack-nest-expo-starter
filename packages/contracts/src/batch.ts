import { z } from "zod";

import { defineHttp } from "./endpoint.js";
import { item } from "./envelope.js";
import { ErrorEnvelopeSchema } from "./error.js";
import { HttpMethodSchema, IdempotencyKeySchema } from "./method.js";

/** The most calls one batch may carry. */
export const MAX_BATCH_CALLS = 10;
const MAX_PATH_LENGTH = 2048;

/** How long the API lets one call of a batch take. */
export const BATCH_CALL_TIMEOUT_MS = 10_000;

/**
 * A path on our own API: it starts with one slash, so it cannot name another host. Half of a letter that takes two units
 * is refused, because it cannot be encoded.
 */
const RequestPathSchema = z
  .string()
  .max(MAX_PATH_LENGTH)
  .regex(/^\/(?![/\\])[^\s\\#\uD800-\uDFFF]*$/u, { error: "Path must start with a single slash and be valid text" });

/** One call inside a batch: an `EndpointRequest` with the key it would have sent as a header. */
export const BatchCallSchema = z.strictObject({
  method: HttpMethodSchema,
  path: RequestPathSchema,
  body: z.json().optional(),
  idempotencyKey: IdempotencyKeySchema.optional(),
});
export type BatchCall = z.infer<typeof BatchCallSchema>;

/** Any endpoint's response, before its own schema has looked at it. */
export const ResponseEnvelopeSchema = z.discriminatedUnion("success", [
  z.object({ success: z.literal(true), data: z.json(), meta: z.json() }),
  ErrorEnvelopeSchema,
]);
export type ResponseEnvelope = z.infer<typeof ResponseEnvelopeSchema>;

/** What one call of a batch would have got if it had been sent alone. */
export const BatchResultSchema = z.object({
  status: z.number().int().min(200).max(599),
  body: ResponseEnvelopeSchema,
});
export type BatchResult = z.infer<typeof BatchResultSchema>;

/**
 * Several calls in one request. Results are in the order of the calls, and a call that fails does not fail the others,
 * so the batch itself succeeds. It is not part of `contract`, so a batch cannot contain a batch.
 */
export const batchEndpoint = defineHttp({
  method: "POST",
  path: "/batch",
  input: { body: z.strictObject({ calls: z.array(BatchCallSchema).min(1).max(MAX_BATCH_CALLS) }) },
  output: item(z.array(BatchResultSchema)),
  queueable: false,
});
