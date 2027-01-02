import type { AggregateEntryWire, GridAnalyticsGroupsRequest, GridAnalyticsGroupsResult } from "@repo/contracts";
import type { GroupKey } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { analyticsExportOf, type AnalyticsExportNames } from "../analytics-export";

const NAMES: AnalyticsExportNames = {
  group: (columnId: string, key: GroupKey): string => `${columnId}=${key.kind === "value" ? key.value : key.kind}`,
  grandTotal: "Total",
};

const REQUEST: GridAnalyticsGroupsRequest = {
  kind: "groups",
  match: { filter: null, search: "" },
  levels: [{ field: "plan", sort: [] }],
  measures: [],
  rowSorting: [],
  grandTotal: true,
  expansion: { default: "collapsed", except: [] },
  pageSizes: [50, 50],
  groupPageSizes: [],
  cursors: [],
};

/** An entry of `measure` holding `value`. */
function entry(measure: string, value: AggregateEntryWire["value"], aggregator = "sum"): AggregateEntryWire {
  return { measure, aggregator, value };
}

describe("analyticsExportOf", () => {
  it("writes each measure's first aggregation in the field's unit, and nothing for a value it cannot write", () => {
    const aggregates: readonly AggregateEntryWire[] = [
      entry("seats", { kind: "decimal", value: "12.5" }),
      entry("seats", { kind: "decimal", value: "99" }, "max"),
      entry("mrr", { kind: "money", currency: "MYR", minor: "4050" }),
      entry("count", { kind: "count", value: 3 }),
      entry("empty", { kind: "empty" }),
      entry("ratio", { kind: "division-by-zero" }),
      entry("broken", { kind: "error", code: "aggregator-failed", message: "no" }),
    ];
    const answer: GridAnalyticsGroupsResult<{ readonly id: string }> = {
      kind: "groups",
      rowCount: 3,
      childCount: 1,
      total: { aggregates },
      idField: "id",
      children: {
        kind: "groups",
        nextCursor: null,
        groups: [{ key: { kind: "empty" }, path: [], conditions: [], rowCount: 3, childCount: 0, aggregates, children: null }],
      },
    };
    const exported = analyticsExportOf({ request: REQUEST, answer }, NAMES);
    expect(exported.content).toEqual({
      kind: "tree",
      nodes: [{ kind: "group", label: "plan=empty", children: [], aggregates: exported.totals?.values, aggregatesAt: "header" }],
    });
    expect(exported.totals?.label).toBe("Total");
    expect([...(exported.totals?.values ?? new Map())]).toEqual([
      ["seats", 12.5],
      ["mrr", 4050],
      ["count", 3],
      ["empty", null],
      ["ratio", null],
      ["broken", null],
    ]);
  });
});
