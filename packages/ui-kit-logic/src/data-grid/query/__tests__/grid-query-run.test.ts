import { type GridQuery, planGridQuery } from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  sampleCatalog,
  sampleQueryArbitrary,
  type SampleRow,
  sampleRowArbitrary,
} from "../../../../test/data-grid/grid-fixtures";
import { compileGridPredicate, emptyGridQuery, matchGridRows, paginateGridRows, runGridQuery, sortGridRows } from "../../index";

const catalog = sampleCatalog();
const rows: readonly SampleRow[] = [
  { id: "a", title: "Milk", revenue: 3, status: "ACTIVE" },
  { id: "b", title: "Bread", revenue: 1, status: "PAUSED" },
  { id: "c", title: "Milk powder", revenue: 2, status: "ACTIVE" },
  { id: "d", title: "Eggs", revenue: null, status: "ACTIVE" },
];
const ids = (list: readonly SampleRow[]): string[] => list.map((row: SampleRow): string => row.id);

describe("paginateGridRows", () => {
  const letters = ["a", "b", "c", "d", "e"];

  it("slices an offset page and counts every row", () => {
    expect(paginateGridRows(letters, { kind: "offset", pageIndex: 1, pageSize: 2 })).toEqual({
      ok: true,
      value: { rows: ["c", "d"], total: 5, nextCursor: null },
    });
  });

  it("pages by cursor, from the start when the cursor is null, and refuses a cursor it never gave out", () => {
    expect(paginateGridRows(letters, { kind: "cursor", cursor: null, pageSize: 2 })).toEqual({
      ok: true,
      value: { rows: ["a", "b"], total: 5, nextCursor: "2" },
    });
    expect(paginateGridRows(letters, { kind: "cursor", cursor: "4", pageSize: 2 })).toEqual({
      ok: true,
      value: { rows: ["e"], total: 5, nextCursor: null },
    });
    expect(paginateGridRows(letters, { kind: "cursor", cursor: "x", pageSize: 2 })).toEqual({
      ok: false,
      error: { code: "invalid-query", message: "Unknown cursor" },
    });
    expect(paginateGridRows(letters, { kind: "cursor", cursor: "9", pageSize: 2 }).ok).toBe(false);
  });
});

describe("runGridQuery", () => {
  it("filters, searches, sorts and pages, counting every row that matches", () => {
    const query: GridQuery = {
      ...emptyGridQuery(1),
      search: "milk",
      sorting: [{ field: "revenue", direction: "asc", nulls: "last" }],
      filter: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "status", operator: "eq", value: "ACTIVE" }],
      },
      pagination: { kind: "offset", pageIndex: 0, pageSize: 1 },
    };
    expect(runGridQuery(rows, query, catalog)).toEqual({
      ok: true,
      value: { rows: rows.filter((row: SampleRow): boolean => row.id === "c"), total: 2, nextCursor: null },
    });
  });

  it("refuses a query the catalogue's policies refuse, with every issue", () => {
    const query: GridQuery = { ...emptyGridQuery(10), sorting: [{ field: "tags", direction: "asc", nulls: "last" }] };
    expect(runGridQuery(rows, query, catalog)).toEqual({
      ok: false,
      error: { code: "invalid-query", message: 'sorting.0.field: The field "tags" is not sortable' },
    });
  });

  it("matches what the plan, the evaluator and the sort give on their own, for any valid query", () => {
    fc.assert(
      fc.property(fc.array(sampleRowArbitrary, { maxLength: 30 }), sampleQueryArbitrary, (sample, query) => {
        const planned = planGridQuery(query, catalog.policies);
        if (!planned.ok) throw new Error("A sample query does not plan");
        const expected = sortGridRows(
          sample.filter(compileGridPredicate(planned.plan.where, catalog)),
          planned.plan.orderBy,
          catalog,
        );
        const matched = matchGridRows(sample, query, catalog);
        expect(matched.ok && ids(matched.value)).toEqual(ids(expected));
        const page = runGridQuery(sample, query, catalog);
        const start = query.pagination.kind === "offset" ? query.pagination.pageIndex * query.pagination.pageSize : 0;
        expect(page.ok && page.value.total).toBe(expected.length);
        expect(page.ok && ids(page.value.rows)).toEqual(ids(expected.slice(start, start + query.pagination.pageSize)));
      }),
    );
  });
});
