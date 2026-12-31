import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_MAX_SEARCH_LENGTH,
  GRID_MAX_SORTS,
  type GridFilterCondition,
  type GridFilterGroup,
  type GridQuery,
  GridQuerySchema,
} from "@repo/contracts";
import { createMemoryGridWarnings, gridQueryKey } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { GRID_FILTER_TREE_ID } from "../../features/filter-builder/filter-tree-slice";
import { createInitialGridState, type GridState } from "../../grid-state";
import { gridQueryOf } from "../grid-query-of";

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

describe("gridQueryOf, its bounds and its key", () => {
  it("sends a date range as gte its start and lt its end, one bound when open and none when empty", () => {
    const warnings = createMemoryGridWarnings();
    const state = createInitialGridState({
      columnFilters: [
        { id: "due", value: { from: 100, to: 200 } },
        { id: "made", value: { from: null, to: 50 } },
        { id: "seen", value: { from: null, to: null } },
        { id: "bad id!", value: { from: 1, to: null } },
      ],
    });
    expect(gridQueryOf(state, () => "last", warnings).filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [
        { kind: "condition", field: "due", operator: "gte", value: 100 },
        { kind: "condition", field: "due", operator: "lt", value: 200 },
        { kind: "condition", field: "made", operator: "lt", value: 50 },
      ],
    });
    expect(warnings.list().map((warning) => warning.subject)).toEqual(["bad id!"]);
  });

  it("keeps within the contract's bounds, leaving out what is past them with a warning", () => {
    const warnings = createMemoryGridWarnings();
    const state = createInitialGridState({
      sorting: Array.from({ length: GRID_MAX_SORTS + 2 }, (_, index) => ({ id: `c${String(index)}`, desc: false })),
      columnFilters: Array.from({ length: GRID_FILTER_MAX_CHILDREN + 1 }, (_, index) => ({
        id: `f${String(index)}`,
        value: "x",
      })),
      globalFilter: ` ${"a".repeat(GRID_MAX_SEARCH_LENGTH - 1)}😀 `,
    });
    const query = gridQueryOf(state, () => "last", warnings);
    expect(query.sorting).toHaveLength(GRID_MAX_SORTS);
    expect(query.filter?.children).toHaveLength(GRID_FILTER_MAX_CHILDREN);
    // The emoji is two UTF-16 units and would pass the limit, so the whole character is left out.
    expect(query.search).toBe("a".repeat(GRID_MAX_SEARCH_LENGTH - 1));
    expect(GridQuerySchema.safeParse(query).success).toBe(true);
    expect(warnings.list().map((warning) => [warning.code, warning.subject])).toEqual([
      ["invalid-option", "sorting"],
      ["invalid-option", "columnFilters"],
      ["invalid-option", "globalFilter"],
    ]);
  });

  it("gives a key (`gridQueryKey`) that changes with the filter and the search, not with the order or the page", () => {
    const base = gridQueryOf(createInitialGridState(), () => "last", createMemoryGridWarnings());
    const paged: GridQuery = { ...base, pagination: { kind: "offset", pageIndex: 3, pageSize: 10 } };
    expect(gridQueryKey(base)).toBe(gridQueryKey(paged));
    expect(gridQueryKey({ ...base, search: "x" })).not.toBe(gridQueryKey(base));
  });

  it("joins the filter builder's tree to the column filters with AND, and sends the column filters alone past the bounds", () => {
    const warnings = createMemoryGridWarnings();
    const title: GridFilterCondition = { kind: "condition", field: "title", operator: "contains", value: "milk" };
    const done: GridFilterCondition = { kind: "condition", field: "done", operator: "eq", value: true };
    const anyOf: GridFilterGroup = { kind: "group", combinator: "or", children: [title, done] };
    const allOf: GridFilterGroup = { kind: "group", combinator: "and", children: [title] };
    const of = (columnFilters: GridState["columnFilters"]): GridQuery["filter"] =>
      gridQueryOf(createInitialGridState({ columnFilters }), () => "last", warnings).filter;

    expect(of([{ id: GRID_FILTER_TREE_ID, value: anyOf }])).toEqual(anyOf);
    expect(
      of([
        { id: "done", value: true },
        { id: GRID_FILTER_TREE_ID, value: anyOf },
      ]),
    ).toEqual({
      kind: "group",
      combinator: "and",
      children: [done, anyOf],
    });
    expect(
      of([
        { id: "done", value: true },
        { id: GRID_FILTER_TREE_ID, value: allOf },
      ]),
    ).toEqual({
      kind: "group",
      combinator: "and",
      children: [done, title],
    });
    let deep: GridFilterGroup = { kind: "group", combinator: "or", children: [title] };
    for (let level = 0; level < 3; level += 1) deep = { kind: "group", combinator: "or", children: [deep] };
    expect(
      of([
        { id: "done", value: true },
        { id: GRID_FILTER_TREE_ID, value: deep },
      ]),
    ).toEqual({
      kind: "group",
      combinator: "and",
      children: [done],
    });
    expect(warnings.list().map((warning) => [warning.code, warning.subject])).toEqual([["invalid-option", GRID_FILTER_TREE_ID]]);
  });
});
