import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { type GridColumnDef, type GridFeature, useGrid } from "@repo/ui/internal/data-grid";
import { ROW_ACTIONS_COLUMN_ID, rowActions } from "@repo/ui/internal/data-grid/features/row-actions/row-actions";
import { DEFAULT_ROW_ACTIONS_LABELS } from "@repo/ui/internal/data-grid/features/row-actions/row-actions-labels";
import type { Column } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import type { GridTableFeatures } from "../../../grid-types";

interface Item {
  readonly id: string;
}

const columns: readonly GridColumnDef<Item>[] = [{ accessorKey: "id", header: "Id" }];

/** The leaf column ids of a grid with `features`, and its configuration. */
function gridOf(features: readonly GridFeature[]): ReturnType<typeof useGrid<Item>> {
  const { result } = renderHook(() =>
    useGrid<Item>({
      data: [{ id: "a" }],
      columns,
      getRowId: (item: Item) => item.id,
      features,
      warnings: createMemoryGridWarnings(),
    }),
  );
  return result.current;
}

describe("rowActions", () => {
  it("adds the actions column last, with its copy and no port by default", () => {
    const grid = gridOf([rowActions({ actions: [{ id: "edit", label: "Edit" }] })]);
    expect(grid.table.getAllLeafColumns().map((column: Column<GridTableFeatures, Item>) => column.id)).toEqual([
      "id",
      ROW_ACTIONS_COLUMN_ID,
    ]);
    expect(grid.table.getColumn(ROW_ACTIONS_COLUMN_ID)?.columnDef.meta).toEqual({ label: "Actions", align: "end" });
    expect(grid.config.rowActions?.port).toBeNull();
    expect(grid.config.rowActions?.labels).toEqual(DEFAULT_ROW_ACTIONS_LABELS);
    expect(grid.config.rowActions?.rowLabel(grid.table.getRow("a"))).toBe("a");
  });

  it("registers nothing when it is off", () => {
    const grid = gridOf([]);
    expect(grid.table.getAllLeafColumns().map((column: Column<GridTableFeatures, Item>) => column.id)).toEqual(["id"]);
    expect(grid.config.rowActions).toBeUndefined();
  });
});
