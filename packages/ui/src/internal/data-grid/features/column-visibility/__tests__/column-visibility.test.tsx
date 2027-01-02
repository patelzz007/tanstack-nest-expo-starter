import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { useGrid, type GridColumnDef, type GridFeature, type GridHandle, type GridState } from "@repo/ui/internal/data-grid";
import {
  columnsMenuTriggerId,
  isLastVisibleColumn,
  leafColumnsInDisplayOrder,
  managedColumns,
} from "@repo/ui/internal/data-grid/features/column-visibility/column-list";
import { columnVisibility } from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility";
import { DEFAULT_COLUMN_VISIBILITY_LABELS } from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility-labels";
import { hasTableFeature } from "@repo/ui/internal/data-grid/grid-columns";
import { type Column, columnOrderingFeature, columnPinningFeature, columnVisibilityFeature } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import type { GridTableFeatures } from "../../../grid-types";

interface Item {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly age: number;
}

const items: readonly Item[] = [{ id: "a", name: "Aisha", city: "Lagos", age: 31 }];

const columns: readonly GridColumnDef<Item>[] = [
  { id: "check", header: "Pick", enableHiding: false, cell: () => null },
  { accessorKey: "name", header: "Name", enableHiding: false },
  { accessorKey: "city", header: "City" },
  { accessorKey: "age", header: "Age" },
];

const pinning: GridFeature = {
  id: "pinning",
  requires: [],
  tableFeatures: { columnOrderingFeature, columnPinningFeature, columnVisibilityFeature },
  tableOptions: { enableColumnPinning: true },
};

/** A grid of the items. */
function gridOf(features: readonly GridFeature[], initialState: Partial<GridState> = {}): GridHandle<Item> {
  return renderHook(() =>
    useGrid<Item>({
      data: items,
      columns,
      getRowId: (item: Item) => item.id,
      features,
      warnings: createMemoryGridWarnings(),
      initialState,
    }),
  ).result.current;
}

/** The ids of some columns. */
function ids(list: readonly Column<GridTableFeatures, Item>[]): readonly string[] {
  return list.map((column: Column<GridTableFeatures, Item>) => column.id);
}

describe("columnVisibility", () => {
  it("hides the columns its slice says, and registers nothing when off", () => {
    const { table } = gridOf([columnVisibility()], { columnVisibility: { city: false } });
    expect(hasTableFeature(table, "columnVisibilityFeature")).toBe(true);
    expect(ids(table.getVisibleLeafColumns())).toEqual(["check", "name", "age"]);
    const off = gridOf([], { columnVisibility: { city: false } });
    expect(hasTableFeature(off.table, "columnVisibilityFeature")).toBe(false);
    expect(off.config.columnVisibility).toBeUndefined();
  });

  it("manages the data columns and the hideable ones, not the grid's own controls", () => {
    const { table } = gridOf([columnVisibility()]);
    expect(ids(managedColumns(table))).toEqual(["name", "city", "age"]);
  });

  it("lists columns in display order: the start block, the rest in column order, the end block", () => {
    const { table } = gridOf([columnVisibility(), pinning], {
      columnOrder: ["age", "city", "name", "check"],
      columnPinning: { start: ["city"], end: ["check"] },
    });
    expect(ids(leafColumnsInDisplayOrder(table))).toEqual(["city", "age", "name", "check"]);
    const unpinned = gridOf([columnVisibility()], { columnOrder: ["age"], columnPinning: { start: ["city"], end: [] } });
    expect(ids(leafColumnsInDisplayOrder(unpinned.table))).toEqual(["check", "name", "city", "age"]);
  });

  it("guards the last visible data column", () => {
    const { table } = gridOf([columnVisibility()], { columnVisibility: { name: false, city: false } });
    const age = table.getColumn("age");
    const city = table.getColumn("city");
    expect(age === undefined ? null : isLastVisibleColumn(table, age)).toBe(true);
    expect(city === undefined ? null : isLastVisibleColumn(table, city)).toBe(false);
    const all = gridOf([columnVisibility()]);
    const allAge = all.table.getColumn("age");
    expect(allAge === undefined ? null : isLastVisibleColumn(all.table, allAge)).toBe(false);
  });

  it("puts its menu at the toolbar's end and, unless told not to, its command in the header menu", () => {
    const feature = columnVisibility({ labels: { trigger: "Spalten" } });
    expect(feature.slots?.toolbarEnd).toBeDefined();
    expect(feature.slots?.headerMenuItems).toBeDefined();
    expect(feature.config?.columnVisibility?.labels.trigger).toBe("Spalten");
    expect(columnVisibility({ headerMenu: false }).slots?.headerMenuItems).toBeUndefined();
    expect(columnsMenuTriggerId("g1")).toBe("g1-columns-menu");
  });

  it("words its announcements in English by default", () => {
    expect(DEFAULT_COLUMN_VISIBILITY_LABELS.shown("City")).toBe("City shown");
    expect(DEFAULT_COLUMN_VISIBILITY_LABELS.hidden("City")).toBe("City hidden. Show it again from the Columns menu");
  });
});
