import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { hasTableFeature, useGrid, type GridColumnDef, type GridFeature, type GridHandle } from "@repo/ui/internal/data-grid";
import { DEFAULT_PAGE_SIZES, pagination } from "@repo/ui/internal/data-grid/features/pagination/pagination";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Item {
  readonly id: string;
}

const data: readonly Item[] = Array.from({ length: 12 }, (_, index): Item => ({ id: String(index) }));
const columns: readonly GridColumnDef<Item>[] = [{ accessorKey: "id", header: "Id" }];

/** A grid of the items with `features`, on the page `pageIndex`. */
function gridWith(features: readonly GridFeature[], pageIndex = 0): GridHandle<Item> {
  const { result } = renderHook(() =>
    useGrid<Item>({
      data,
      columns,
      getRowId: (item: Item) => item.id,
      features,
      warnings: createMemoryGridWarnings(),
      initialState: { pagination: { kind: "offset", pageIndex, pageSize: 5 } },
    }),
  );
  return result.current;
}

describe("pagination", () => {
  it("registers TanStack's row pagination, which pages local rows", () => {
    const grid = gridWith([pagination()], 2);
    expect(hasTableFeature(grid.table, "rowPaginationFeature")).toBe(true);
    expect(grid.table.getRowModel().rows.map((row) => row.id)).toEqual(["10", "11"]);
    expect(grid.config.pagination?.pageSizes).toEqual(DEFAULT_PAGE_SIZES);
    expect(grid.config.pagination?.labels.nextPage).toBe("Next page");
  });

  it("registers nothing when it is off, so every row shows", () => {
    const grid = gridWith([], 2);
    expect(hasTableFeature(grid.table, "rowPaginationFeature")).toBe(false);
    expect(grid.table.getRowModel().rows).toHaveLength(12);
    expect(grid.config.pagination).toBeUndefined();
  });

  it("takes its page sizes and copy", () => {
    const grid = gridWith([pagination({ pageSizes: [5, 15], labels: { nextPage: "Suivante" } })]);
    expect(grid.config.pagination).toMatchObject({
      pageSizes: [5, 15],
      labels: { nextPage: "Suivante", firstPage: "First page" },
    });
  });
});
