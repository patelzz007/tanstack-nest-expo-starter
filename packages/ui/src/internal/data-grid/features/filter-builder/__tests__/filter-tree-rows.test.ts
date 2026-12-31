import type { GridFilterGroup } from "@repo/contracts";
import { createMemoryGridWarnings, type GridWarnings } from "@repo/ui-kit-logic";
import { type GridColumnDef, type GridFeature, useGrid } from "@repo/ui/internal/data-grid";
import { filterBuilder } from "@repo/ui/internal/data-grid/features/filter-builder/filter-builder";
import { createFilterTreeFn } from "@repo/ui/internal/data-grid/features/filter-builder/filter-tree-rows";
import { GRID_FILTER_TREE_ID } from "@repo/ui/internal/data-grid/features/filter-builder/filter-tree-slice";
import { filtering } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import type { ColumnFiltersState } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly points: number;
  readonly done: boolean;
  readonly tags: readonly string[] | { readonly odd: true };
  readonly children?: readonly Task[];
}

const tasks: readonly Task[] = [
  { id: "a", title: "Buy milk", points: 3, done: false, tags: ["home"] },
  { id: "b", title: "Walk the dog", points: 5, done: true, tags: ["home", "dog"] },
  {
    id: "c",
    title: "Read",
    points: 8,
    done: false,
    tags: { odd: true },
    children: [{ id: "c1", title: "Chapter one", points: 1, done: true, tags: [] }],
  },
];
const columns: readonly GridColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "points", header: "Points" },
  { accessorKey: "done", header: "Done" },
  { accessorKey: "tags", header: "Tags" },
];
const builder = filterBuilder({
  columns: {
    title: { kind: "text" },
    points: { kind: "number" },
    done: { kind: "boolean" },
    tags: { kind: "multi", options: [{ value: "dog", label: "Dog" }] },
  },
});

const anyOf: GridFilterGroup = {
  kind: "group",
  combinator: "or",
  children: [
    { kind: "condition", field: "tags", operator: "in", values: ["dog"] },
    { kind: "condition", field: "points", operator: "gte", value: 8 },
  ],
};

/** The grid of `filters` with `features`. */
function gridOf(
  filters: ColumnFiltersState,
  features: readonly GridFeature[],
  warnings: GridWarnings = createMemoryGridWarnings(),
) {
  return renderHook(() =>
    useGrid<Task>({
      data: tasks,
      columns,
      getRowId: (task: Task) => task.id,
      getSubRows: (task: Task) => task.children,
      features,
      warnings,
      initialState: { columnFilters: filters },
    }),
  );
}

/** The ids of the rows `filters` keep, top-level rows only. */
function kept(filters: ColumnFiltersState, features: readonly GridFeature[] = [filtering(), builder]): readonly string[] {
  return gridOf(filters, features)
    .result.current.table.getRowModel()
    .rows.map((row) => row.id);
}

describe("the filter builder's tree on local rows", () => {
  it("keeps the rows the tree matches, joined with the column filters, in either feature order", () => {
    expect(kept([{ id: GRID_FILTER_TREE_ID, value: anyOf }])).toEqual(["b", "c"]);
    expect(kept([{ id: GRID_FILTER_TREE_ID, value: anyOf }], [builder, filtering()])).toEqual(["b", "c"]);
    expect(
      kept([
        { id: "title", value: "dog" },
        { id: GRID_FILTER_TREE_ID, value: anyOf },
      ]),
    ).toEqual(["b"]);
  });

  it("keeps a parent with its sub-rows, and every row the model holds", () => {
    const { result } = gridOf([{ id: GRID_FILTER_TREE_ID, value: anyOf }], [filtering(), builder]);
    const model = result.current.table.getFilteredRowModel();
    expect(model.flatRows.map((row) => row.id)).toEqual(["b", "c", "c1"]);
    expect(Object.keys(model.rowsById)).toEqual(["b", "c", "c1"]);
    expect(result.current.table.getFilteredRowModel()).toBe(model);
  });

  it("leaves the tree out without the builder, or when it is not a filter", () => {
    expect(kept([])).toEqual(["a", "b", "c"]);
    expect(kept([{ id: GRID_FILTER_TREE_ID, value: anyOf }], [filtering()])).toEqual(["a", "b", "c"]);
    expect(kept([{ id: GRID_FILTER_TREE_ID, value: "dog" }])).toEqual(["a", "b", "c"]);
  });

  it("passes every row, with a warning, when the tree names a column the builder does not list", () => {
    const warnings = createMemoryGridWarnings();
    const unknown: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "owner", operator: "eq", value: "me" }],
    };
    const { result } = gridOf([{ id: GRID_FILTER_TREE_ID, value: unknown }], [filtering(), builder], warnings);
    expect(result.current.table.getRowModel().rows.map((row) => row.id)).toEqual(["a", "b", "c"]);
    expect(warnings.list().map((warning) => [warning.code, warning.subject])).toContainEqual([
      "filter-without-column",
      GRID_FILTER_TREE_ID,
    ]);
  });

  it("passes a row its test is asked about with a value that is not a filter", () => {
    const { result } = gridOf([], [filtering(), builder]);
    const row = result.current.table.getRowModel().rows.at(0);
    if (row === undefined) throw new Error("No row");
    const test = createFilterTreeFn<Task>([], createMemoryGridWarnings());
    expect(test(row, GRID_FILTER_TREE_ID, "dog")).toBe(true);
  });

  it("is turned off with a warning when the filtering feature is not on", () => {
    const warnings = createMemoryGridWarnings();
    gridOf([], [builder], warnings);
    expect(warnings.list().map((warning) => warning.subject)).toContain("filterBuilder");
  });
});
