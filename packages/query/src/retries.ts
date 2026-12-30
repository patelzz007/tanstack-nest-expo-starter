import type { RequestError } from "./request-error.js";

/** Limits retries to failures that may pass. A 4xx is final, however many retries the caller allows. */
export function limitRetries(allowed = 0): (failures: number, error: RequestError) => boolean {
  return (failures, error): boolean => error.retryable && failures < allowed;
}
