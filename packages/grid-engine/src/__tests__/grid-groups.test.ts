import type {
  GridAnalyticsChildren,
  GridAnalyticsGroupRow,
  GridAnalyticsGroupsRequest,
  GridAnalyticsGroupsResult,
  GridGroupKey,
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
