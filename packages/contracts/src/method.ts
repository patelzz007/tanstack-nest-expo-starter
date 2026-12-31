import { z } from "zod";

export const HttpMethodSchema = z.enum(["GET", "QUERY", "POST", "PUT", "PATCH", "DELETE"]);
export type HttpMethod = z.infer<typeof HttpMethodSchema>;

/** The header that tells the API that two requests are the same change sent twice. */
export const IDEMPOTENCY_KEY_HEADER = "idempotency-key";
/** In small letters, so that a key is the same one however it was written. */
export const IdempotencyKeySchema = z.uuid().toLowerCase();

const READ_METHODS: ReadonlySet<HttpMethod> = new Set<HttpMethod>(["GET", "QUERY"]);
const KEYED_METHODS: ReadonlySet<HttpMethod> = new Set<HttpMethod>(["POST", "PATCH", "DELETE"]);

/** Whether a method only reads. Reads and writes are batched apart, and only writes need an `Origin` check. */
export function isReadMethod(method: HttpMethod): boolean {
  return READ_METHODS.has(method);
}

/**
 * Whether a repeated request would not be answered like the first, so that a change needs an idempotency key: a POST or
 * PATCH would change something again, and a DELETE would find nothing left to delete. A repeated PUT is harmless, except that restoring from the admin's trash a
 * second time says the todo is no longer there.
 */
export function needsIdempotencyKey(method: HttpMethod): boolean {
  return KEYED_METHODS.has(method);
}
