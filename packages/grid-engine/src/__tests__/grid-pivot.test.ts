import type { GridAnalyticsPivotRequest, GridAnalyticsPivotResult, GridGroupKey, GridPivotGroup } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { NORTH_WON, pivotRequest, SALE_ROWS, type Sale, SALES } from "../../test/analytics-rows.js";
import { analysePivot } from "../grid-pivot.js";
import { GridRefusal } from "../grid-refusal.js";

/** The pivot of the sample for a request with these parts. */
function pivot(parts: Partial<GridAnalyticsPivotRequest> = {}, rows: readonly Sale[] = SALE_ROWS): GridAnalyticsPivotResult {
  return analysePivot(rows, SALES, pivotRequest(parts));
}

/** A path's text: each key's value, `∅` for the empty one. */
function text(path: readonly GridGroupKey[]): string {
  return path.map((key: GridGroupKey): string => (key.kind === "value" ? key.value : "∅")).join("/");
}

/** Each group as `rows × columns = sum`. */
function cells(result: GridAnalyticsPivotResult): string[] {
  return result.groups.map((group: GridPivotGroup): string => {
    const sum = group.aggregates.at(0)?.value;
    return `${text(group.path)} × ${text(group.columnPath)} = ${sum?.kind === "money" ? sum.minor : String(sum?.kind)}`;
  });
}

describe("a pivot", () => {
  it("lists every level's groups depth-first, the column levels by key, with the grand total", () => {
    const result = pivot();

    expect(cells(result)).toEqual([
      "East ×  = 50",
      "East × 2 = 50",
      "North ×  = 3500",
      "North × 1 = 1000",
      "North × 2 = 2500",
      "South ×  = 4001",
      "South × 1 = 4000",
      "South × 2 = 1",
      "∅ ×  = 15",
      "∅ × 1 = 7",
      "∅ × 10 = 8",
    ]);
    expect(result.total).toEqual({
      rowCount: 7,
      aggregates: [{ measure: "amount", aggregator: "sum", value: { kind: "money", currency: "MYR", minor: "7566" } }],
    });
    expect(result.truncated).toBeNull();
  });

  it("lists only the deepest groups without subtotals, and no total unless asked", () => {
    const result = pivot({ totals: { subtotals: false, grand: false } });

    expect(cells(result)).toEqual([
      "East × 2 = 50",
      "North × 1 = 1000",
      "North × 2 = 2500",
      "South × 1 = 4000",
      "South × 2 = 1",
      "∅ × 1 = 7",
      "∅ × 10 = 8",
    ]);
    expect(result.total).toBeNull();
  });

  it("orders the rows by an aggregate, and gives an error value for an aggregator the server lacks", () => {
    const result = pivot({
      groupBy: [{ field: "region", sort: { by: "aggregate", measure: "amount", aggregator: "sum", direction: "desc" } }],
      pivotBy: [],
      measures: [
        { id: "amount", field: "amount", aggregations: [{ aggregator: "sum" }] },
        {
          id: "score",
          field: "score",
          aggregations: [{ aggregator: "average" }, { aggregator: "mode", scale: 2, rounding: "half-up" }],
        },
      ],
    });

    expect(cells(result)).toEqual(["South ×  = 4001", "North ×  = 3500", "East ×  = 50", "∅ ×  = 15"]);
    expect(result.groups.at(1)?.aggregates.slice(1)).toEqual([
      { measure: "score", aggregator: "average", value: { kind: "decimal", value: "0.15" } },
      {
        measure: "score",
        aggregator: "mode",
        value: { kind: "error", code: "unknown-aggregator", message: "The server does not compute mode" },
      },
    ]);
    const unknown = pivot({
      groupBy: [{ field: "region", sort: { by: "aggregate", measure: "amount", aggregator: "mode", direction: "desc" } }],
      pivotBy: [],
    });
    expect(cells(unknown)).toEqual(["East ×  = 50", "North ×  = 3500", "South ×  = 4001", "∅ ×  = 15"]);
  });

  it("takes the median and the weighted average of a cell, the weight a field of the measure", () => {
    const result = pivot({
      pivotBy: [],
      measures: [
        {
          id: "amount",
          field: "amount",
          weightField: "quarter",
          aggregations: [{ aggregator: "median" }, { aggregator: "weightedAverage" }],
        },
        { id: "bare", field: "amount", aggregations: [{ aggregator: "weightedAverage" }] },
      ],
    });
    const north = result.groups.find((group) => text(group.path) === "North");
    expect(north?.aggregates).toEqual([
      { measure: "amount", aggregator: "median", value: { kind: "money", currency: "MYR", minor: "1750" } },
      { measure: "amount", aggregator: "weightedAverage", value: { kind: "money", currency: "MYR", minor: "2000" } },
      {
        measure: "bare",
        aggregator: "weightedAverage",
        value: {
          kind: "error",
          code: "aggregator-failed",
          message: "A weighted average of amount needs the column that weighs each row",
        },
      },
    ]);
  });

  it("counts the groups it leaves out past its group limit", () => {
    const result = pivot({ maxGroups: 3 });

    expect(result.groups).toHaveLength(3);
    expect(result.truncated).toEqual({ hiddenGroups: 8, hiddenRows: 10 });
  });

  it("spreads across at most 200 column paths, counting the groups of the others", () => {
    const rows = Array.from({ length: 250 }, (_, quarter: number): Sale => ({
      ...NORTH_WON,
      id: `q${String(quarter)}`,
      quarter,
    }));
    const result = pivot({ groupBy: [], totals: { subtotals: false, grand: true } }, rows);

    expect(result.groups).toHaveLength(200);
    expect(result.truncated).toEqual({ hiddenGroups: 50, hiddenRows: 50 });
    expect(result.total?.rowCount).toBe(250);
  });

  it("names every field it may not filter, group or aggregate", () => {
    let errors: Record<string, string[]> = {};
    try {
      pivot({
        match: { filter: null, search: "" },
        groupBy: [{ field: "amount", sort: { by: "key", direction: "asc", nulls: "last" } }],
        pivotBy: [{ field: "secret" }],
        measures: [{ id: "status", field: "status", aggregations: [{ aggregator: "count" }, { aggregator: "sum" }] }],
      });
    } catch (error) {
      if (error instanceof GridRefusal) errors = error.fieldErrors;
    }
    expect(errors).toEqual({
      "body.groupBy.0.field": ["No column amount can be grouped by"],
      "body.pivotBy.0.field": ["No column secret can be grouped by"],
      "body.measures.0.aggregations": ["The column status holds no numbers, so it can only be counted"],
    });
  });
});

describe("a pivot's percentage of total", () => {
  it("divides by the grand total, or by the group one level up", () => {
    const result = analysePivot(
      SALE_ROWS,
      SALES,
      pivotRequest({
        measures: [
          { id: "share", field: "amount", aggregations: [{ aggregator: "percentOfTotal", scale: 4 }] },
          { id: "ofParent", field: "amount", aggregations: [{ aggregator: "percentOfTotal", scale: 4, percentOf: "parent" }] },
        ],
      }),
    );
    const shares = result.groups.map((group: GridPivotGroup): string[] =>
      group.aggregates.map((entry): string => (entry.value.kind === "decimal" ? entry.value.value : entry.value.kind)),
    );
    const north = result.groups.findIndex(({ path, columnPath }) => text(path) === "North" && columnPath.length === 0);
    expect(shares.at(north)).toEqual(["0.4626", "0.4626"]);
    expect(shares.at(north + 1)).toEqual(["0.1322", "0.2857"]);
    const total = result.total?.aggregates.map((entry): string => (entry.value.kind === "decimal" ? entry.value.value : ""));
    expect(total).toEqual(["1", "1"]);
  });
});

describe("a pivot's value filters and column scope (#51, round 2)", () => {
  it("leaves out the rows of the row groups whose aggregate fails a filter, everywhere, and counts them", () => {
    const result = pivot({
      valueFilters: {
        levels: [{ field: "region" }],
        filters: [{ depth: 0, measure: "amount", aggregator: "sum", operator: "gte", value: "35" }],
      },
    });

    // East (RM 0.50) and the empty region (RM 0.15) fall below RM 35: their 3 rows count in no column and no total.
    expect(cells(result).filter((cell: string): boolean => cell.includes(" ×  ="))).toEqual([
      "North ×  = 3500",
      "South ×  = 4001",
    ]);
    expect(result.total?.rowCount).toBe(4);
    expect(result.hidden).toEqual({ rowCount: 3 });
    expect(pivot().hidden).toBeUndefined();
  });

  it("screens a deeper level inside the groups that pass, and stops at the deepest filter", () => {
    const result = pivot({
      groupBy: [{ field: "region", sort: { by: "key", direction: "asc", nulls: "last" } }],
      pivotBy: [],
      valueFilters: {
        levels: [{ field: "region" }, { field: "status" }],
        filters: [
          { depth: 0, measure: "amount", aggregator: "sum", operator: "gt", value: "1" },
          { depth: 1, measure: "amount", aggregator: "sum", operator: "lt", value: "30" },
        ],
      },
    });

    // East and the empty region fail the first (3 rows). Inside the rest, North won (RM 10) and lost (RM 25) are under
    // RM 30 and stay; South won (RM 40) is left out, South lost (RM 0.01) stays.
    expect(cells(result)).toEqual(["North ×  = 3500", "South ×  = 1"]);
    expect(result.hidden).toEqual({ rowCount: 4 });
    const inner = pivot({
      pivotBy: [],
      valueFilters: {
        levels: [{ field: "region" }, { field: "status" }],
        filters: [{ depth: 1, measure: "amount", aggregator: "sum", operator: "lt", value: "30" }],
      },
    });
    expect(inner.hidden).toEqual({ rowCount: 1 });
  });

  it("works the pivot out within the column groups of the scope only", () => {
    const result = pivot({
      pivotBy: [],
      columnScope: { fields: ["quarter"], paths: [[{ kind: "value", value: "2" }], [{ kind: "value", value: "10" }]] },
    });

    expect(cells(result)).toEqual(["East ×  = 50", "North ×  = 2500", "South ×  = 1", "∅ ×  = 8"]);
    expect(result.total?.rowCount).toBe(4);
  });

  it("refuses a value filter or a scope on a field it cannot group by", () => {
    let errors: Readonly<Record<string, readonly string[]>> = {};
    try {
      pivot({
        valueFilters: {
          levels: [{ field: "secret" }],
          filters: [{ depth: 0, measure: "amount", aggregator: "sum", operator: "gt", value: "0" }],
        },
        columnScope: { fields: ["secret"], paths: [[{ kind: "null" }]] },
      });
    } catch (error) {
      if (error instanceof GridRefusal) errors = error.fieldErrors;
    }
    expect(Object.keys(errors)).toEqual(["body.valueFilters.levels.0.field", "body.columnScope.fields.0.field"]);
  });
});
