import { type RequestError, toRequestError } from "../request-error.js";

/**
 * Waits until changes that were made together are all done, and returns the errors of those that failed, the first to
 * fail first. For one message about all of them, make each with `toast: false`.
 */
export async function collectFailures<TOutput>(changes: readonly Promise<TOutput>[]): Promise<RequestError[]> {
  const failures: RequestError[] = [];
  await Promise.all(
    changes.map(async (change): Promise<void> => {
      try {
        await change;
      } catch (error) {
        failures.push(toRequestError(error));
      }
    }),
  );

  return failures;
}
