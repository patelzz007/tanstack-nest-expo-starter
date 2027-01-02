import type {
  GridAnalyticsChildren,
  GridAnalyticsGroupRow,
  GridAnalyticsGroupsRequest,
  GridAnalyticsGroupsResult,
  GridGroupKey,
  GridGroupSort,
} from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { groupsRequest, NORTH_WON, SALE_ROWS, type Sale, SALES } from "../../test/analytics-rows.js";
import { analyseGroups } from "../grid-groups.js";
import { GridRefusal } from "../grid-refusal.js";

const north: GridGroupKey = { kind: "value", value: "North" };

/** The grouped view of the sample for a request with these parts. */
function analyse(
  parts: Partial<GridAnalyticsGroupsRequest> = {},
  rows: readonly Sale[] = SALE_ROWS,
): GridAnalyticsGroupsResult<Sale> {
  return analyseGroups(rows, SALES, groupsRequest(parts));
}

/** The field errors a call fails with, which must be a validation error. */
function refusal(call: () => object): Record<string, string[]> {
  try {
    call();
  } catch (error) {
    if (error instanceof GridRefusal) return error.fieldErrors;
    throw error;
  }
  throw new Error("It did not fail");
}

/** The group rows of a page, which must hold groups. */
function groupsOf(children: GridAnalyticsChildren<Sale> | null): readonly GridAnalyticsGroupRow<Sale>[] {
  if (children?.kind !== "groups") throw new Error("Not a page of groups");
  return children.groups;
}

/** The ids of the records of a page, which must hold records. */
function idsOf(children: GridAnalyticsChildren<Sale> | null): string[] {
  if (children?.kind !== "rows") throw new Error("Not a page of records");
  return children.rows.map(({ id }: Sale): string => id);
}

/** The key text of each group of a page. */
function keysOf(children: GridAnalyticsChildren<Sale> | null): string[] {
  return groupsOf(children).map(({ key }): string => (key.kind === "value" ? key.value : "∅"));
}

describe("a grouped view", () => {
  it("groups by a level, with each group's key, path, conditions, counts, aggregates and records", () => {
    const result = analyse({ rowSorting: [{ field: "amount", direction: "desc", nulls: "last" }] });

    expect(result).toMatchObject({ kind: "groups", rowCount: 7, childCount: 4, idField: "id" });
    expect(result.total).toEqual({
      aggregates: [{ measure: "amount", aggregator: "sum", value: { kind: "money", currency: "MYR", minor: "7566" } }],
    });
    expect(keysOf(result.children)).toEqual(["East", "North", "South", "∅"]);
    const [, first, , empty] = groupsOf(result.children);
    expect(first).toEqual({
      key: north,
      path: [north],
      conditions: [{ kind: "condition", field: "region", operator: "eq", value: "North" }],
      rowCount: 2,
      childCount: 2,
      aggregates: [{ measure: "amount", aggregator: "sum", value: { kind: "money", currency: "MYR", minor: "3500" } }],
      children: { kind: "rows", rows: [SALE_ROWS.at(1), NORTH_WON], nextCursor: null },
    });
    expect(empty?.conditions).toEqual([{ kind: "condition", field: "region", operator: "isEmpty" }]);
    expect(idsOf(empty?.children ?? null)).toEqual(["s6", "s5"]);
  });

  it("opens only the groups its expansion asks for, and leaves out the total unless asked", () => {
    const result = analyse({ expansion: { default: "collapsed", except: [[north]] }, grandTotal: false });

    expect(result.total).toBeNull();
    expect(groupsOf(result.children).map(({ children }) => children?.kind ?? null)).toEqual([null, "rows", null, null]);
    const closed = analyse({ expansion: { default: "expanded", except: [[north]] } });
    expect(groupsOf(closed.children).map(({ children }) => children?.kind ?? null)).toEqual(["rows", null, "rows", "rows"]);
  });

  it("groups level by level, each ordered its own way, the conditions of every level on each group", () => {
    const result = analyse({
      levels: [
        { field: "status", sort: [{ by: "aggregate", measure: "amount", aggregator: "sum", direction: "desc", nulls: "last" }] },
        { field: "active", sort: [{ by: "key", direction: "desc", nulls: "last" }] },
      ],
    });

    expect(result.childCount).toBe(3);
    expect(keysOf(result.children)).toEqual(["won", "lost", "open"]);
    const [won] = groupsOf(result.children);
    expect(won?.childCount).toBe(1);
    const [active] = groupsOf(won?.children ?? null);
    expect(active).toMatchObject({
      path: [
        { kind: "value", value: "won" },
        { kind: "value", value: "true" },
      ],
      conditions: [
        { kind: "condition", field: "status", operator: "eq", value: "won" },
        { kind: "condition", field: "active", operator: "eq", value: true },
      ],
      rowCount: 3,
      childCount: 3,
    });
    expect(idsOf(active?.children ?? null)).toEqual(["s1", "s3", "s4"]);
  });

  it("lists the records themselves with no level, after the filter and the search", () => {
    const result = analyse({
      levels: [],
      match: {
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "status", operator: "neq", value: "lost" }],
        },
        search: "o",
      },
    });

    expect(result.rowCount).toBe(5);
    expect(result.childCount).toBe(5);
    expect(idsOf(result.children)).toEqual(["s1", "s3", "s4", "s5", "s6"]);
  });
});

describe("pages of a group's children", () => {
  it("cuts each depth's page to its size, and goes on from the cursor it gave", () => {
    const first = analyse({ pageSizes: [3, 1] });
    expect(keysOf(first.children)).toEqual(["East", "North", "South"]);
    const northGroup = groupsOf(first.children).at(1);
    expect(idsOf(northGroup?.children ?? null)).toEqual(["s1"]);
    const topCursor = first.children.nextCursor;
    const northCursor = northGroup?.children?.nextCursor ?? null;
    if (topCursor === null || northCursor === null) throw new Error("There was no next page");

    const next = analyse({
      pageSizes: [3, 1],
      cursors: [
        { path: [], cursor: topCursor },
        { path: [{ kind: "value", value: "North" }], cursor: northCursor },
      ],
    });
    expect(keysOf(next.children)).toEqual(["∅"]);
    expect(next.children.nextCursor).toBeNull();
    const again = analyse({ pageSizes: [3, 1], cursors: [{ path: [{ kind: "value", value: "North" }], cursor: northCursor }] });
    expect(idsOf(groupsOf(again.children).at(1)?.children ?? null)).toEqual(["s2"]);
  });

  it("gives one group its own page size, the others keeping their depth's", () => {
    const result = analyse({ pageSizes: [50, 1], groupPageSizes: [{ path: [north], pageSize: 2 }] });

    expect(groupsOf(result.children).map(({ children }) => idsOf(children))).toEqual([["s4"], ["s1", "s2"], ["s3"], ["s5"]]);
  });

  it("takes the largest page when no size is given, and an empty page past the end", () => {
    expect(keysOf(analyse({ pageSizes: [] }).children)).toEqual(["East", "North", "South", "∅"]);
    const cursor = analyse({ pageSizes: [2] }).children.nextCursor;
    if (cursor === null) throw new Error("There was no next page");
    const shrunk = analyse({ pageSizes: [2], cursors: [{ path: [], cursor }] }, SALE_ROWS.slice(0, 1));
    expect(shrunk.children).toEqual({ kind: "groups", groups: [], nextCursor: null });
  });

  it("gives a numbered page of the top level for a pager, counting every group, and no cursor on from it", () => {
    const second = analyse({ pageSizes: [2, 1], topPage: { pageIndex: 1 } });
    expect(second.childCount).toBe(4);
    expect(keysOf(second.children)).toEqual(["South", "∅"]);
    expect(second.children.nextCursor).toBeNull();
    const first = analyse({ pageSizes: [2, 1], topPage: { pageIndex: 0 } });
    expect(keysOf(first.children)).toEqual(["East", "North"]);
    expect(first.children.nextCursor).toBeNull();
    expect(idsOf(groupsOf(first.children).at(1)?.children ?? null)).toEqual(["s1"]);
    expect(groupsOf(first.children).at(1)?.children?.nextCursor).not.toBeNull();
    expect(analyse({ pageSizes: [2], topPage: { pageIndex: 9 } }).children).toEqual({
      kind: "groups",
      groups: [],
      nextCursor: null,
    });
  });

  it("pages the records themselves by number when there is no level", () => {
    const records = analyse({ levels: [], pageSizes: [2], topPage: { pageIndex: 1 } });
    expect(idsOf(records.children)).toHaveLength(2);
    expect(records.children.nextCursor).toBeNull();
    expect(idsOf(records.children)).toEqual(idsOf(analyse({ levels: [], pageSizes: [4] }).children).slice(2, 4));
  });

  it("refuses a cursor of another group, of another request, or not of ours", () => {
    const cursor = analyse({ pageSizes: [2] }).children.nextCursor;
    if (cursor === null) throw new Error("There was no next page");

    expect(refusal(() => analyse({ pageSizes: [2], cursors: [{ path: [north], cursor }] }))).toEqual({
      "body.cursors.0.cursor": ["This cursor belongs to another group"],
    });
    expect(
      refusal(() =>
        analyse({ pageSizes: [2], grandTotal: true, levels: [{ field: "status", sort: [] }], cursors: [{ path: [], cursor }] }),
      ),
    ).toEqual({
      "body.cursors.0.cursor": ["Start again from the first page"],
    });
    expect(refusal(() => analyse({ cursors: [{ path: [], cursor: "not-a-cursor" }] }))).toEqual({
      "body.cursors.0.cursor": ["Start again from the first page"],
    });
  });

  it("stops short of the node bound, with a cursor where each page stopped", () => {
    const rows = Array.from({ length: 8000 }, (_, index: number): Sale => ({
      ...NORTH_WON,
      id: `r${String(index).padStart(5, "0")}`,
      region: `R${String(index % 20).padStart(2, "0")}`,
    }));
    const result = analyse({ pageSizes: [50, 500] }, rows);
    const groups = groupsOf(result.children);
    const loaded = groups.map(({ children }) => (children?.kind === "rows" ? children.rows.length : -1));

    expect(groups).toHaveLength(20);
    expect(loaded.reduce((sum: number, count: number): number => sum + count, 0)).toBe(5000 - 20);
    expect(loaded.slice(0, 12)).toEqual(Array.from({ length: 12 }, () => 400));
    expect(loaded.slice(12)).toEqual([180, 0, 0, 0, 0, 0, 0, 0]);
    expect(groups.every(({ children }) => children?.nextCursor !== null)).toBe(false);
    expect(groups.at(-1)?.children?.nextCursor).not.toBeNull();
  });
});

describe("what the catalog does not allow", () => {
  it("names every field it may not filter, sort, group or aggregate, at once", () => {
    expect(
      refusal(() =>
        analyse({
          match: {
            filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "secret", operator: "isEmpty" }] },
            search: "",
          },
          rowSorting: [{ field: "secret", direction: "asc", nulls: "last" }],
          levels: [{ field: "amount", sort: [] }],
          measures: [{ id: "status", field: "status", aggregations: ["count", "average"], scale: 0, rounding: "half-even" }],
        }),
      ),
    ).toEqual({
      "body.match.filter.children.0.field": ["No column secret can be filtered"],
      "body.rowSorting.0.field": ["No column secret can be sorted"],
      "body.levels.0.field": ["No column amount can be grouped by"],
      "body.measures.0.aggregations": ["The column status holds no numbers, so it can only be counted"],
    });
  });
});

/** The text of one aggregate of a group, by aggregator: a decimal's or money's text, or its kind. */
function aggregateText(group: { readonly aggregates: GridAnalyticsGroupRow<Sale>["aggregates"] }, aggregator: string): string {
  const value = group.aggregates.find((entry) => entry.aggregator === aggregator)?.value;
  if (value?.kind === "decimal") return value.value;
  if (value?.kind === "money") return value.minor;
  return String(value?.kind);
}

const SHARE: GridAnalyticsGroupsRequest["measures"] = [
  { id: "amount", field: "amount", aggregations: ["sum", "percentOfTotal"], scale: 4, rounding: "half-even" },
];

describe("a grouped view's percentage of total", () => {
  it("divides each group's sum by the grand total, and the grand total by itself", () => {
    const result = analyse({ measures: SHARE });
    expect(groupsOf(result.children).map((group) => aggregateText(group, "percentOfTotal"))).toEqual([
      "0.0066",
      "0.4626",
      "0.5288",
      "0.002",
    ]);
    expect(result.total === null ? null : aggregateText(result.total, "percentOfTotal")).toBe("1");
  });

  it("divides by the parent group's sum, the grand total's at the top, and orders groups by it", () => {
    const measures: GridAnalyticsGroupsRequest["measures"] = [
      {
        id: "amount",
        field: "amount",
        aggregations: ["sum", "percentOfTotal"],
        scale: 4,
        rounding: "half-even",
        percentOf: "parent",
      },
    ];
    const sort: GridGroupSort[] = [
      { by: "aggregate", measure: "amount", aggregator: "percentOfTotal", direction: "desc", nulls: "last" },
    ];
    const result = analyse({
      measures,
      levels: [
        { field: "region", sort: [] },
        { field: "status", sort },
      ],
    });
    const [, northGroup] = groupsOf(result.children);
    expect(northGroup === undefined ? null : aggregateText(northGroup, "percentOfTotal")).toBe("0.4626");
    const children = northGroup?.children ?? null;
    expect(keysOf(children)).toEqual(["lost", "won"]);
    expect(groupsOf(children).map((group) => aggregateText(group, "percentOfTotal"))).toEqual(["0.7143", "0.2857"]);
  });

  it("says a division by zero when the base sums to zero, and empty when no row holds a number", () => {
    const zero = analyse({ measures: SHARE }, [{ ...NORTH_WON, amount: 0 }]);
    expect(aggregateText(groupsOf(zero.children).at(0) ?? { aggregates: [] }, "percentOfTotal")).toBe("division-by-zero");
    const scores: GridAnalyticsGroupsRequest["measures"] = [
      { id: "score", field: "score", aggregations: ["percentOfTotal"], scale: 2, rounding: "half-even" },
    ];
    const empty = analyse({ measures: scores }, [{ ...NORTH_WON, score: null }]);
    expect(aggregateText(groupsOf(empty.children).at(0) ?? { aggregates: [] }, "percentOfTotal")).toBe("empty");
  });
});

describe("a grouped view's group filters", () => {
  it("leaves out the groups that fail, money in major units, and counts them and their rows", () => {
    const result = analyse({ having: [{ depth: 0, measure: "amount", aggregator: "sum", operator: "gte", value: "35" }] });
    expect(keysOf(result.children)).toEqual(["North", "South"]);
    expect(result).toMatchObject({ rowCount: 7, childCount: 2, hidden: { groups: 2, rows: 3 } });
    expect(result.total === null ? null : aggregateText(result.total, "sum")).toBe("7566");
  });

  it("compares with every operator", () => {
    const northRows = SALE_ROWS.filter((sale: Sale): boolean => sale.region === "North");
    const shown = (operator: "eq" | "ne" | "gt" | "gte" | "lt" | "lte", value: string): number =>
      analyse({ having: [{ depth: 0, measure: "amount", aggregator: "sum", operator, value }] }, northRows).childCount;
    expect([shown("eq", "35"), shown("ne", "35"), shown("gt", "34.99"), shown("gt", "35")]).toEqual([1, 0, 1, 0]);
    expect([shown("gte", "35.01"), shown("lt", "35.01"), shown("lt", "35"), shown("lte", "35")]).toEqual([0, 1, 0, 1]);
  });

  it("compares a number measure as it is, and fails an aggregate that is no number", () => {
    const scores: GridAnalyticsGroupsRequest["measures"] = [
      { id: "score", field: "score", aggregations: ["sum"], scale: 2, rounding: "half-even" },
    ];
    const over = analyse({
      measures: scores,
      having: [{ depth: 0, measure: "score", aggregator: "sum", operator: "gt", value: "5" }],
    });
    expect(keysOf(over.children)).toEqual(["∅"]);
    const empty = analyse(
      { measures: scores, having: [{ depth: 0, measure: "score", aggregator: "sum", operator: "lt", value: "100" }] },
      [{ ...NORTH_WON, score: null }],
    );
    expect(empty).toMatchObject({ childCount: 0, hidden: { groups: 1, rows: 1 } });
  });

  it("filters a deeper level: the parent keeps its rows and aggregates, shows fewer children, and closed groups count", () => {
    const measures: GridAnalyticsGroupsRequest["measures"] = [
      { id: "amount", field: "amount", aggregations: ["sum", "count"], scale: 2, rounding: "half-even" },
    ];
    const levels: GridAnalyticsGroupsRequest["levels"] = [
      { field: "region", sort: [] },
      { field: "status", sort: [] },
    ];
    const having: GridAnalyticsGroupsRequest["having"] = [
      { depth: 1, measure: "amount", aggregator: "count", operator: "gte", value: "2" },
    ];
    const open = analyse({ measures, levels, having });
    const [, northGroup] = groupsOf(open.children);
    expect(northGroup).toMatchObject({ rowCount: 2, childCount: 0, children: { kind: "groups", groups: [] } });
    expect(northGroup === undefined ? null : aggregateText(northGroup, "sum")).toBe("3500");
    expect(open.hidden).toEqual({ groups: 5, rows: 5 });
    const closed = analyse({ measures, levels, having, expansion: { default: "collapsed", except: [] } });
    expect(closed.hidden).toEqual({ groups: 5, rows: 5 });
    const both = analyse({
      measures,
      levels,
      having: [...(having ?? []), { depth: 0, measure: "amount", aggregator: "sum", operator: "gte", value: "40" }],
    });
    expect(keysOf(both.children)).toEqual(["South"]);
    expect(both.hidden).toEqual({ groups: 5, rows: 7 });
  });

  it("says nothing of hidden groups without group filters", () => {
    expect(Object.hasOwn(analyse(), "hidden")).toBe(false);
    expect(analyse({ having: [] }).hidden).toBeUndefined();
  });
});
