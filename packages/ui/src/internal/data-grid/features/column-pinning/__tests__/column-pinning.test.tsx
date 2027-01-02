import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { type GridColumnDef, type GridFeature, type GridHandle, useGrid } from "@repo/ui/internal/data-grid";
import { columnPinning } from "@repo/ui/internal/data-grid/features/column-pinning/column-pinning";
import { DEFAULT_COLUMN_PINNING_LABELS } from "@repo/ui/internal/data-grid/features/column-pinning/column-pinning-labels";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Item {
  readonly id: string;
  readonly name: string;
  readonly price: number;
}

const columns: readonly GridColumnDef<Item>[] = [
  { accessorKey: "name", header: "Name", size: 120 },
  { id: "money", header: "Money", columns: [{ accessorKey: "price", header: "Price", size: 90 }] },
  { accessorKey: "id", header: "Id", size: 60 },
];

/** A grid of one item with the given features and pinned columns. */
function gridWith(features: readonly GridFeature[], start: readonly string[], end: readonly string[]): GridHandle<Item> {
  const { result } = renderHook(() =>
    useGrid<Item>({
      data: [{ id: "a", name: "Pear", price: 3 }],
      columns,
      getRowId: (item: Item) => item.id,
      features,
      warnings: createMemoryGridWarnings(),
      initialState: { columnPinning: { start: [...start], end: [...end] } },
    }),
  );
  return result.current;
}

describe("columnPinning", () => {
  it("registers TanStack's pinning, sizing and visibility, and orders the start block first and the end block last", () => {
    const { table, config } = gridWith([columnPinning()], ["id"], ["name"]);
    expect(Object.keys(table.options.features)).toEqual(
      expect.arrayContaining(["columnPinningFeature", "columnSizingFeature", "columnVisibilityFeature"]),
    );
    expect(
      table
        .getHeaderGroups()
        .at(-1)
        ?.headers.map((header) => header.column.id),
    ).toEqual(["id", "price", "name"]);
    expect(table.getColumn("id")?.getStart("start")).toBe(0);
    expect(table.getColumn("name")?.getAfter("end")).toBe(0);
    expect(
      table
        .getRowModel()
        .rows.at(0)
        ?.getVisibleCells()
        .map((cell) => cell.column.id),
    ).toEqual(["id", "price", "name"]);
    expect(config.columnPinning?.labels.pinStart).toBe("Pin to start");
  });

  it("registers nothing when it is off", () => {
    const { table } = gridWith([], ["id"], []);
    expect(Object.keys(table.options.features)).not.toContain("columnPinningFeature");
  });

  it("has English copy for every message, and takes the grid's own", () => {
    expect(DEFAULT_COLUMN_PINNING_LABELS.pinned("Name", "start")).toBe("Name pinned to the start");
    expect(DEFAULT_COLUMN_PINNING_LABELS.pinned("Name", "end")).toBe("Name pinned to the end");
    expect(DEFAULT_COLUMN_PINNING_LABELS.unpinned("Name")).toBe("Name unpinned");
    const { config } = gridWith([columnPinning({ labels: { unpin: "Release" } })], [], []);
    expect(config.columnPinning?.labels.unpin).toBe("Release");
    expect(config.columnPinning?.labels.pinEnd).toBe("Pin to end");
  });
});
