import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { type GridColumnDef, type GridFeature, useGrid } from "@repo/ui/internal/data-grid";
import { ROW_SELECTION_COLUMN_ID, rowSelection } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { DEFAULT_ROW_SELECTION_LABELS } from "@repo/ui/internal/data-grid/features/row-selection/row-selection-labels";
import type { Column } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import type { GridTableFeatures } from "../../../grid-types";

interface Item {
  readonly id: string;
  readonly name: string;
}

const items: readonly Item[] = [
  { id: "a", name: "Apple" },
  { id: "b", name: "Bread" },
];
const columns: readonly GridColumnDef<Item>[] = [{ accessorKey: "name", header: "Name" }];

/** A grid of the items with `features`. */
function gridOf(features: readonly GridFeature[]): ReturnType<typeof useGrid<Item>> {
  const { result } = renderHook(() =>
    useGrid<Item>({ data: items, columns, getRowId: (item: Item) => item.id, features, warnings: createMemoryGridWarnings() }),
  );
  return result.current;
}

describe("rowSelection", () => {
  it("registers TanStack's row selection, the checkbox column first, and its configuration", () => {
    const grid = gridOf([rowSelection()]);
    expect(grid.table.getAllLeafColumns().map((column: Column<GridTableFeatures, Item>) => column.id)).toEqual([
      ROW_SELECTION_COLUMN_ID,
      "name",
    ]);
    expect(grid.table.getColumn(ROW_SELECTION_COLUMN_ID)?.columnDef.meta?.label).toBe("Select");
    expect(grid.table.getColumn(ROW_SELECTION_COLUMN_ID)?.columnDef.enableSorting).toBe(false);
    expect(grid.config.rowSelection?.mode).toBe("multiple");
    expect(grid.config.rowSelection?.labels).toEqual(DEFAULT_ROW_SELECTION_LABELS);
    expect(grid.table.getRowModel().rows.at(0)?.getCanMultiSelect()).toBe(true);
    const bread = grid.table.getRow("b");
    expect(grid.config.rowSelection?.rowLabel(bread)).toBe("b");
  });

  it("selects one row at a time in single mode, and asks the grid's rule which rows can be", () => {
    const grid = gridOf([rowSelection({ mode: "single", enableRow: (row) => row.id !== "a" })]);
    const rows = grid.table.getRowModel().rows;
    expect(rows.map((row) => row.getCanSelect())).toEqual([false, true]);
    expect(rows.at(1)?.getCanMultiSelect()).toBe(false);
    expect(grid.config.rowSelection?.mode).toBe("single");
  });

  it("registers nothing when it is off", () => {
    const grid = gridOf([]);
    expect(grid.table.getAllLeafColumns().map((column: Column<GridTableFeatures, Item>) => column.id)).toEqual(["name"]);
    expect(Object.keys(grid.table.options.features)).not.toContain("rowSelectionFeature");
    expect(grid.config.rowSelection).toBeUndefined();
  });

  it("words its counts in English with thousands separators", () => {
    const labels = DEFAULT_ROW_SELECTION_LABELS;
    expect(labels.selectRow("Apple")).toBe("Select row Apple");
    expect(labels.pageSelected(1)).toBe("The row on this page is selected.");
    expect(labels.selectAllMatching(12345)).toBe("Select all 12,345 matching rows");
    expect(labels.allMatchingSelected(1, 0)).toBe("All 1 matching row is selected.");
    expect(labels.allMatchingSelected(1, 2)).toBe("1 matching row is selected.");
    expect(labels.selectedCount(12345)).toBe("12,345 rows selected");
  });
});
