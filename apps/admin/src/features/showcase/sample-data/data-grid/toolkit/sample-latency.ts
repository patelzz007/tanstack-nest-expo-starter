// A pretend server's delay for the showcase's server tables. The rows and the query run on the kit's own read port
// (`createArrayGridQueryPort`, the same operators and order a server applies); this only makes each answer arrive
// after a wait, so a reader sees the loading and updating states. An app's real port calls its API through
// `@repo/query` instead (DATA-SOURCES.md).
import type { GridPage, GridQuery } from "@repo/contracts";
import { gridErr, type GridCallOptions, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";

/** What a query replaced while it waited answers. */
export const SAMPLE_QUERY_REPLACED: GridLoadError = { code: "aborted", message: "The query was replaced by a newer one" };

/** Waits `ms`, or stops early when `signal` aborts. Says whether the wait ran to its end. */
function wait(ms: number, signal: AbortSignal | undefined): Promise<boolean> {
  return new Promise((resolve): void => {
    const timer = setTimeout((): void => {
      resolve(true);
    }, ms);
    signal?.addEventListener("abort", (): void => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

/** `port`, answering each query after `latencyMs`; a query cancelled while it waits answers `aborted`. */
export function withSampleLatency<TRow>(port: GridQueryPort<TRow>, latencyMs: number): GridQueryPort<TRow> {
  return {
    capabilities: port.capabilities,
    load: async (query: GridQuery, call: GridCallOptions): Promise<GridResult<GridPage<TRow>, GridLoadError>> => {
      const finished = await wait(latencyMs, call.signal);
      return finished ? port.load(query, call) : gridErr(SAMPLE_QUERY_REPLACED);
    },
  };
}
