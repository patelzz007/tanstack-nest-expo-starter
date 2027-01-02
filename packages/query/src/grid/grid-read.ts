// What the grid's read adapters share (#51): one read through the cache, cancelled by the caller's signal, with its
// failure said in the grid's ports' terms. Only types come from `@repo/ui-kit-logic`.

import type { GridLoadError, GridResult } from "@repo/ui-kit-logic";
import type { QueryClient, UnusedSkipTokenOptions } from "@tanstack/react-query";

import { type RequestError, toRequestError } from "../request-error.js";

/** The options this package adds to a read, as the adapters pass them to `queryOptions`. */
export interface GridReadOptions {
  readonly retry: number;
}

/** The query options of one read, as `api.<resource>.<endpoint>.queryOptions(input, options)` returns them. */
export type GridReadQuery<TOutput> = UnusedSkipTokenOptions<TOutput, RequestError, TOutput>;

/** How often a grid's read that may pass is tried again, unless a source says otherwise. A 4xx never is. */
export const DEFAULT_GRID_RETRY = 2;

const FORBIDDEN = new Set(["UNAUTHENTICATED", "FORBIDDEN"]);
const INVALID = new Set(["VALIDATION_FAILED", "NOT_FOUND"]);

/** The answer to a read whose caller stopped waiting. */
export const ABORTED: GridLoadError = { code: "aborted", message: "The load was cancelled" };

/** A failed read, as the grid's ports say it. */
export function gridLoadError(error: RequestError, aborted: boolean): GridLoadError {
  if (aborted || error.reason === "cancelled") return ABORTED;
  if (FORBIDDEN.has(error.code)) return { code: "forbidden", message: error.message };
  if (error.reason === "invalid" || INVALID.has(error.code)) return { code: "invalid-query", message: error.message };
  return { code: "unavailable", message: error.message };
}

/**
 * Reads once through the cache: one request for one input however many ask, an answer from the cache while it is
 * fresh. When `signal` aborts, the request is cancelled and the read answers `aborted`.
 */
export async function readThroughCache<TOutput>(
  queryClient: QueryClient,
  options: GridReadQuery<TOutput>,
  signal: AbortSignal | undefined,
): Promise<GridResult<TOutput, GridLoadError>> {
  /** Whether the caller has stopped waiting; read anew each time, since it changes while the read runs. */
  const aborted = (): boolean => signal?.aborted === true;
  if (aborted()) return { ok: false, error: ABORTED };
  const cancel = (): void => void queryClient.cancelQueries({ queryKey: options.queryKey, exact: true });
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    return { ok: true, value: await queryClient.fetchQuery(options) };
  } catch (error) {
    return { ok: false, error: gridLoadError(toRequestError(error), aborted()) };
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}
