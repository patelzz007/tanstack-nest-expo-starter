import {
  type GridAggregateRequest,
  type GridAnalyticsRequest,
  type GridAnalyticsResult,
  GRID_AGGREGATE_LIMITS,
  GRID_MAX_PIVOT_GROUPS,
} from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { GridAnalyticsPort } from "../../ports/grid-read-ports";
import { gridErr, gridOk } from "../../types/grid-result";
import { analyticsPivotSource } from "../analytics-pivot";

/** One record. */
interface Sale {
  readonly id: string;
}

const request: GridAggregateRequest = {
  groupBy: [{ field: "region", sort: { by: "key", direction: "asc", nulls: "last" } }],
  pivotBy: [{ field: "quarter" }],
  measures: [{ id: "amount", field: "amount", aggregations: [{ aggregator: "sum" }] }],
  totals: { subtotals: true, grand: true },
  maxGroups: 100,
};
const match = { filter: null, search: "acme" };

/** A port that answers `answer`, and keeps what it was asked. */
function portAnswering(answer: Awaited<ReturnType<GridAnalyticsPort<Sale>["analyse"]>>): {
  readonly port: GridAnalyticsPort<Sale>;
  readonly asked: GridAnalyticsRequest[];
} {
  const asked: GridAnalyticsRequest[] = [];
  return {
    asked,
    port: {
      analyse: async (sent: GridAnalyticsRequest) => {
        asked.push(sent);
        return answer;
      },
    },
  };
}

const pivot: GridAnalyticsResult<Sale> = {
  kind: "pivot",
  groups: [{ path: [{ kind: "value", value: "North" }], columnPath: [], rowCount: 2, aggregates: [] }],
  total: { rowCount: 2, aggregates: [] },
  truncated: null,
};

describe("the pivot over the analytics port", () => {
  const signal = new AbortController().signal;

  it("asks the port for the pivot with the grid's match bound, and answers its groups", async () => {
    const { port, asked } = portAnswering(gridOk(pivot));

    await expect(analyticsPivotSource(port, match).aggregate(request, { signal })).resolves.toEqual({
      groups: pivot.groups,
      total: pivot.total,
      truncated: null,
    });
    expect(asked).toEqual([{ kind: "pivot", match, ...request }]);
  });

  it("asks for no more groups than the analytics endpoint sends, whatever the plan allows", async () => {
    const { port, asked } = portAnswering(gridOk(pivot));

    await analyticsPivotSource(port, match).aggregate({ ...request, maxGroups: GRID_AGGREGATE_LIMITS.maxGroups }, { signal });
    expect(asked.at(0)).toMatchObject({ kind: "pivot", maxGroups: GRID_MAX_PIVOT_GROUPS });
  });

  it("rejects a request the contract refuses, a failed load and an answer that is not a pivot", async () => {
    const { port } = portAnswering(gridErr({ code: "unavailable", message: "Down" }));
    const source = analyticsPivotSource(port, match);

    await expect(source.aggregate({ ...request, maxGroups: 0 }, { signal })).rejects.toThrow("cannot be asked");
    await expect(source.aggregate(request, { signal })).rejects.toThrow("Down");
    const groups = portAnswering(
      gridOk({
        kind: "groups",
        rowCount: 0,
        childCount: 0,
        total: null,
        idField: "id",
        children: { kind: "rows", rows: [], nextCursor: null },
      }),
    );
    await expect(analyticsPivotSource(groups.port, match).aggregate(request, { signal })).rejects.toThrow("with groups");
  });

  it("rejects with the signal's reason when the load was aborted", async () => {
    const controller = new AbortController();
    const reason = new Error("Superseded");
    controller.abort(reason);
    const { port } = portAnswering(gridErr({ code: "aborted", message: "Aborted" }));

    await expect(analyticsPivotSource(port, match).aggregate(request, { signal: controller.signal })).rejects.toBe(reason);
  });
});
