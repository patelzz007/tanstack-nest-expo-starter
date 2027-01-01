// The pivot view over the analytics port (#51, round 2): the `ServerPivotSource` the pivot plan asks, answered by a
// `GridAnalyticsPort`'s pivot, with the grid's match (its filter and search) bound. The plan and the reading of the
// answer stay the pivot's own (`planServerPivot`, `serverPivotResult`); this only carries each request to the port.

import {
  type GridAggregateRequest,
  type GridAggregateResponse,
  GridAnalyticsPivotRequestSchema,
  type GridMatch,
  GRID_MAX_PIVOT_GROUPS,
} from "@repo/contracts";

import type { ServerPivotSource } from "../pivot/server-pivot";
import type { GridAnalyticsPort } from "../ports/grid-read-ports";

/** The reason a load failed, as the pivot's source rejects with it: the signal's own reason when it was aborted. */
function failure(message: string, signal: AbortSignal): Error {
  return signal.aborted && signal.reason instanceof Error ? signal.reason : new Error(message);
}

/**
 * A pivot source that asks `port`, over the rows `match` matches. The pivot's plan may allow more groups than the
 * analytics endpoint sends at once (`GRID_MAX_PIVOT_GROUPS`), so the request asks for at most that many, and the
 * answer says when there were more.
 */
export function analyticsPivotSource<TRow>(port: GridAnalyticsPort<TRow>, match: GridMatch): ServerPivotSource {
  return {
    aggregate: async (request: GridAggregateRequest, { signal }): Promise<GridAggregateResponse> => {
      const parsed = GridAnalyticsPivotRequestSchema.safeParse({
        kind: "pivot",
        match,
        ...request,
        maxGroups: Math.min(request.maxGroups, GRID_MAX_PIVOT_GROUPS),
      });
      if (!parsed.success) throw new Error(`The pivot cannot be asked of the server: ${parsed.error.message}`);
      const answer = await port.analyse(parsed.data, { signal });
      if (!answer.ok) throw failure(answer.error.message, signal);
      if (answer.value.kind !== "pivot") throw new Error("The server answered a pivot with groups.");
      const { groups, total, truncated } = answer.value;
      return { groups, total, truncated };
    },
  };
}
