import type { GridQuery } from "@repo/contracts";
import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { createInitialGridState } from "../../grid-state";
import { gridMatchKey, gridQueryOf } from "../grid-query-of";

describe("gridQueryOf", () => {
  it("sends the sorting with each column's null order, the filters, the trimmed search and the page", () => {
    const warnings = createMemoryGridWarnings();
    const state = createInitialGridState({
      sorting: [
        { id: "title", desc: true },
        { id: "bad id!", desc: false },
      ],
      columnFilters: [
        { id: "title", value: " milk " },
        { id: "done", value: true },
        { id: "rank", value: 3 },
        { id: "tag", value: ["a", 2] },
      ],
      globalFilter: "  dog ",
      pagination: { kind: "cursor", cursor: "c1", pageSize: 25 },
    });
    const query = gridQueryOf(state, (id: string) => (id === "title" ? "first" : "last"), warnings);
    expect(query).toEqual({
      sorting: [{ field: "title", direction: "desc", nulls: "first" }],
      filter: {
        kind: "group",
        combinator: "and",
        children: [
          { kind: "condition", field: "title", operator: "contains", value: "milk" },
          { kind: "condition", field: "done", operator: "eq", value: true },
          { kind: "condition", field: "rank", operator: "eq", value: 3 },
          { kind: "condition", field: "tag", operator: "in", values: ["a", 2] },
        ],
      },
      search: "dog",
      pagination: { kind: "cursor", cursor: "c1", pageSize: 25 },
      grouping: [],
    });
    expect(warnings.list()).toEqual([]);
  });

  it("leaves out a filter the wire cannot carry, with a warning, and sends no filter when none is left", () => {
    const warnings = createMemoryGridWarnings();
    const state = createInitialGridState({
      columnFilters: [
        { id: "title", value: "   " },
        { id: "when", value: { from: 1 } },
      ],
      sorting: [{ id: "title", desc: false }],
    });
    const query = gridQueryOf(state, () => "last", warnings);
    expect(query.filter).toBeNull();
    expect(query.sorting).toEqual([{ field: "title", direction: "asc", nulls: "last" }]);
    expect(warnings.list().map((warning) => [warning.code, warning.subject])).toEqual([
      ["filter-without-column", "title"],
      ["filter-without-column", "when"],
    ]);
  });
});

describe("gridMatchKey", () => {
  it("changes with the filter and the search, not with the order or the page", () => {
    const base = gridQueryOf(createInitialGridState(), () => "last", createMemoryGridWarnings());
    const paged: GridQuery = { ...base, pagination: { kind: "offset", pageIndex: 3, pageSize: 10 } };
    expect(gridMatchKey(base)).toBe(gridMatchKey(paged));
    expect(gridMatchKey({ ...base, search: "x" })).not.toBe(gridMatchKey(base));
  });
});
