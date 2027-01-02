import type { GridQuery } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { createGridQuery, emptyGridQuery } from "../../index";

const query: GridQuery = {
  sorting: [{ field: "title", direction: "asc", nulls: "last" }],
  filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "done", operator: "eq", value: false }] },
  search: "milk",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 20 },
  grouping: [],
};

describe("createGridQuery", () => {
  it("builds a query that holds the contract's invariants", () => {
    expect(createGridQuery(query)).toEqual({ ok: true, value: query });
  });

  it("returns an error value, never a throw, for a query that breaks one", () => {
    const result = createGridQuery({ ...query, sorting: [...query.sorting, ...query.sorting] });
    expect(result).toEqual({
      ok: false,
      error: { code: "invalid-query", issues: [{ path: "sorting", message: "Sort each column once" }] },
    });
  });

  it("names the path of a nested issue", () => {
    const result = createGridQuery({ ...query, pagination: { kind: "offset", pageIndex: -1, pageSize: 20 } });
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.error.issues.map((issue) => issue.path)).toEqual(["pagination.pageIndex"]);
  });

  it("refuses something that is not a query at all", () => {
    const result = createGridQuery({ rows: 3 });
    expect(result.ok).toBe(false);
  });
});

describe("emptyGridQuery", () => {
  it("is the first page, unsorted, unfiltered and ungrouped", () => {
    expect(emptyGridQuery(25)).toEqual({
      sorting: [],
      filter: null,
      search: "",
      pagination: { kind: "offset", pageIndex: 0, pageSize: 25 },
      grouping: [],
    });
  });
});
