// The sorting feature keeps the sort state and tells the grid each column's null order; the server sorts (#51, round 2).
import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { sorting, useGrid, type GridColumnDef } from "@repo/ui/internal/data-grid";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Item {
  readonly id: string;
  readonly name: string;
}

const items: readonly Item[] = [
  { id: "b", name: "Pear" },
  { id: "a", name: "Apple" },
];
const columns: readonly GridColumnDef<Item>[] = [{ accessorKey: "name", header: "Name" }];

describe("sorting", () => {
  it("sets TanStack's sort options and tells the grid its null order", () => {
    const { result } = renderHook(() =>
      useGrid<Item>({
        data: items,
        columns,
        getRowId: (item: Item) => item.id,
        features: [sorting({ multi: false, maxColumns: 2, removable: false, descFirst: true, labels: { sortHint: "Trier" } })],
        warnings: createMemoryGridWarnings(),
      }),
    );
    const { options } = result.current.table;
    expect([options.enableMultiSort, options.maxMultiSortColCount, options.enableSortingRemoval, options.sortDescFirst]).toEqual([
      false,
      2,
      false,
      true,
    ]);
    expect(result.current.config.sorting?.labels.sortHint).toBe("Trier");
    expect(result.current.config.sorting?.nulls).toBe("last");
  });

  it("keeps a sort as state and leaves the rows in the server's order", () => {
    const { result } = renderHook(() =>
      useGrid<Item>({
        data: items,
        columns,
        getRowId: (item: Item) => item.id,
        features: [sorting({ nulls: "first" })],
        warnings: createMemoryGridWarnings(),
        initialState: { sorting: [{ id: "name", desc: false }] },
      }),
    );
    expect(result.current.state.sorting).toEqual([{ id: "name", desc: false }]);
    expect(result.current.table.getRowModel().rows.map((row) => row.id)).toEqual(["b", "a"]);
    expect(result.current.config.sorting?.nulls).toBe("first");
  });
});
