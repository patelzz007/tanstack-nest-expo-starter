import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { useGrid, type GridColumnDef, type GridFeature, type GridHandle } from "@repo/ui/internal/data-grid";
import { globalSearch } from "@repo/ui/internal/data-grid/features/global-search/global-search";
import { DEFAULT_GLOBAL_SEARCH_LABELS } from "@repo/ui/internal/data-grid/features/global-search/global-search-labels";
import { hasTableFeature } from "@repo/ui/internal/data-grid/grid-columns";
import { filterFn_includesString, type Row } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import type { GridTableFeatures } from "../../../grid-types";

interface Item {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly age: number;
}

const items: readonly Item[] = [
  { id: "a", name: "Aisha", city: "Lagos", age: 31 },
  { id: "b", name: "Bala", city: "Kano", age: 25 },
  { id: "c", name: "Chen", city: "Lagos", age: 40 },
];

const columns: readonly GridColumnDef<Item>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "city", header: "City", enableGlobalFilter: false },
  { accessorKey: "age", header: "Age" },
];

/** A grid of the items with the given features and search. */
function gridOf(features: readonly GridFeature[], search: string): GridHandle<Item> {
  return renderHook(() =>
    useGrid<Item>({
      data: items,
      columns,
      getRowId: (item: Item) => item.id,
      features,
      warnings: createMemoryGridWarnings(),
      initialState: { globalFilter: search },
    }),
  ).result.current;
}

/** The ids of the rows a search keeps. */
function matching(search: string): readonly string[] {
  return gridOf([globalSearch()], search)
    .table.getRowModel()
    .rows.map((row: Row<GridTableFeatures, Item>) => row.id);
}

describe("globalSearch", () => {
  it("keeps the rows with a column containing the text, case ignored, numbers included", () => {
    expect(matching("")).toEqual(["a", "b", "c"]);
    expect(matching("CHE")).toEqual(["c"]);
    expect(matching("25")).toEqual(["b"]);
    expect(matching("a")).toEqual(["a", "b"]);
  });

  it("leaves out a column that opts out of the search", () => {
    expect(matching("lagos")).toEqual([]);
  });

  it("matches with TanStack's includesString through its automatic filter function", () => {
    const { table } = gridOf([globalSearch()], "x");
    expect(hasTableFeature(table, "globalFilteringFeature")).toBe(true);
    expect(table.getGlobalFilterFn()).toBe(filterFn_includesString);
  });

  it("registers nothing when it is off", () => {
    const { table, config } = gridOf([], "che");
    expect(hasTableFeature(table, "globalFilteringFeature")).toBe(false);
    expect(table.getRowModel().rows).toHaveLength(3);
    expect(config.globalSearch).toBeUndefined();
  });

  it("carries its pause and copy, with a floor of zero and overridable labels", () => {
    const { config } = gridOf([globalSearch({ debounceMs: -5, labels: { label: "Find" } })], "");
    expect(config.globalSearch?.debounceMs).toBe(0);
    expect(config.globalSearch?.labels.label).toBe("Find");
    expect(gridOf([globalSearch()], "").config.globalSearch?.debounceMs).toBe(300);
  });

  it("words its announcements in English by default", () => {
    expect(DEFAULT_GLOBAL_SEARCH_LABELS.matches(0)).toBe("No rows match");
    expect(DEFAULT_GLOBAL_SEARCH_LABELS.matches(1)).toBe("1 row matches");
    expect(DEFAULT_GLOBAL_SEARCH_LABELS.matches(12)).toBe("12 rows match");
    expect(DEFAULT_GLOBAL_SEARCH_LABELS.cleared(null)).toBe("Search cleared");
    expect(DEFAULT_GLOBAL_SEARCH_LABELS.cleared(1)).toBe("Search cleared, 1 row");
    expect(DEFAULT_GLOBAL_SEARCH_LABELS.cleared(3)).toBe("Search cleared, 3 rows");
  });
});
