// The pivot view over the analytics port (#51, round 2): the `ServerPivotSource` the pivot plan asks, answered by a
// `GridAnalyticsPort`'s pivot, with the grid's match (its filter and search) bound. The plan and the reading of the
// answer stay the pivot's own (`planServerPivot`, `serverPivotResult`); this only carries each request to the port,
// value filters and column scope included, and lets the pivot peek at and preload what the port holds, so a server
// render can carry the pivot.

import {
  type GridAnalyticsPivotRequest,
  GridAnalyticsPivotRequestSchema,
  type GridAnalyticsResult,
  type GridMatch,
  GRID_MAX_PIVOT_GROUPS,
} from "@repo/contracts";

import type { ServerPivotRequestBody, ServerPivotResponse, ServerPivotSource } from "../pivot/server-pivot";
import type { GridAnalyticsPort } from "../ports/grid-read-ports";

/** The reason a load failed, as the pivot's source rejects with it: the signal's own reason when it was aborted. */
function failure(message: string, signal: AbortSignal): Error {
  return signal.aborted && signal.reason instanceof Error ? signal.reason : new Error(message);
}

/** The outcome of making the port's request of one of the plan's. */
type PivotRequestRead =
  | { readonly ok: true; readonly request: GridAnalyticsPivotRequest }
  | { readonly ok: false; readonly message: string };

/**
 * The port's request of one of the plan's, over the rows `match` matches. The pivot's plan may allow more groups than
 * the analytics endpoint sends at once (`GRID_MAX_PIVOT_GROUPS`), so it asks for at most that many, and the answer
 * says when there were more.
 */
function portRequest(request: ServerPivotRequestBody, match: GridMatch): PivotRequestRead {
  const parsed = GridAnalyticsPivotRequestSchema.safeParse({
    kind: "pivot",
    match,
    ...request,
    maxGroups: Math.min(request.maxGroups, GRID_MAX_PIVOT_GROUPS),
  });
  return parsed.success
    ? { ok: true, request: parsed.data }
    : { ok: false, message: `The pivot cannot be asked of the server: ${parsed.error.message}` };
}

/** A pivot answer as the plan reads it; `null` when the port answered a grouped view. */
function pivotResponse<TRow>(answer: GridAnalyticsResult<TRow>): ServerPivotResponse | null {
  if (answer.kind !== "pivot") return null;
  const { groups, total, truncated, hidden } = answer;
  return hidden === undefined ? { groups, total, truncated } : { groups, total, truncated, hidden };
}

/** A pivot source that asks `port`, over the rows `match` matches. */
export function analyticsPivotSource<TRow>(port: GridAnalyticsPort<TRow>, match: GridMatch): ServerPivotSource {
  return {
    aggregate: async (request: ServerPivotRequestBody, { signal }): Promise<ServerPivotResponse> => {
      const asked = portRequest(request, match);
      if (!asked.ok) throw new Error(asked.message);
      const answer = await port.analyse(asked.request, { signal });
      if (!answer.ok) throw failure(answer.error.message, signal);
      const response = pivotResponse(answer.value);
      if (response === null) throw new Error("The server answered a pivot with groups.");
      return response;
    },
    peek: (request: ServerPivotRequestBody): ServerPivotResponse | null => {
      const asked = portRequest(request, match);
      const held = asked.ok ? (port.peek?.(asked.request) ?? null) : null;
      return held === null ? null : pivotResponse(held);
    },
    preload: (request: ServerPivotRequestBody): PromiseLike<void> | null => {
      const asked = portRequest(request, match);
      return asked.ok ? (port.preload?.(asked.request) ?? null) : null;
    },
  };
}
