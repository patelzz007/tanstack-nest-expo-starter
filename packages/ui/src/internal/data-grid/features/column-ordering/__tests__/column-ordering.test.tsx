import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { useGrid, type GridColumnDef, type GridFeature, type GridHandle, type GridState } from "@repo/ui/internal/data-grid";
import {
  inInitialOrder,
  moveBy,
  moveTo,
  withSubsetOrder,
} from "@repo/ui/internal/data-grid/features/column-ordering/column-order";
import { columnOrdering } from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering";
import { DEFAULT_COLUMN_ORDERING_LABELS } from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering-labels";
import { hasTableFeature } from "@repo/ui/internal/data-grid/grid-columns";
import type { Column } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import type { GridTableFeatures } from "../../../grid-types";

interface Item {
  readonly id: string;
  readonly a: string;
  readonly b: string;
  readonly c: string;
}

const columns: readonly GridColumnDef<Item>[] = [
  { accessorKey: "a", header: "A" },
  { accessorKey: "b", header: "B" },
  { accessorKey: "c", header: "C" },
];

/** A grid with the given features and state. */
function gridOf(features: readonly GridFeature[], initialState: Partial<GridState>): GridHandle<Item> {
  return renderHook(() =>
    useGrid<Item>({
      data: [{ id: "1", a: "x", b: "y", c: "z" }],
      columns,
      getRowId: (item: Item) => item.id,
      features,
      warnings: createMemoryGridWarnings(),
      initialState,
    }),
  ).result.current;
}

/** The visible leaf columns' ids. */
function shown(grid: GridHandle<Item>): readonly string[] {
  return grid.table.getAllLeafColumns().map((column: Column<GridTableFeatures, Item>) => column.id);
}

const uniqueIds = fc.uniqueArray(fc.string({ minLength: 1, maxLength: 3 }), { maxLength: 12 });

describe("columnOrdering", () => {
  it("orders the columns by the slice with TanStack's column ordering, and registers nothing when off", () => {
    const on = gridOf([columnOrdering()], { columnOrder: ["c", "a"] });
    expect(hasTableFeature(on.table, "columnOrderingFeature")).toBe(true);
    expect(shown(on)).toEqual(["c", "a", "b"]);
    const off = gridOf([], { columnOrder: ["c", "a"] });
    expect(hasTableFeature(off.table, "columnOrderingFeature")).toBe(false);
    expect(shown(off)).toEqual(["a", "b", "c"]);
    expect(off.config.columnOrdering).toBeUndefined();
  });

  it("carries its copy and leaves the header menu out when told", () => {
    const feature = columnOrdering({ labels: { trigger: "Order" }, headerMenu: false });
    expect(feature.config?.columnOrdering?.labels.trigger).toBe("Order");
    expect(feature.slots?.headerMenuItems).toBeUndefined();
    expect(columnOrdering().slots?.headerMenuItems).toBeDefined();
    expect(DEFAULT_COLUMN_ORDERING_LABELS.moved("City", 2, 4)).toBe("City moved to position 2 of 4");
    expect(DEFAULT_COLUMN_ORDERING_LABELS.cancelled("City", 1, 4)).toBe(
      "Moving City was cancelled. It is back at position 1 of 4",
    );
  });

  it("reorders a subset in its own slots, keeping every other id in place (property)", () => {
    fc.assert(
      fc.property(
        uniqueIds.chain((all: readonly string[]) =>
          fc.tuple(fc.constant(all), fc.shuffledSubarray([...all]), fc.shuffledSubarray([...all])),
        ),
        ([all, subset, extra]: readonly [readonly string[], readonly string[], readonly string[]]) => {
          const next = withSubsetOrder(all, subset);
          expect(next.toSorted()).toEqual(all.toSorted());
          const members = new Set(subset);
          next.forEach((id: string, index: number) => {
            if (!members.has(id)) expect(all.at(index)).toBe(id);
          });
          expect(next.filter((id: string) => members.has(id))).toEqual(subset);
          expect(withSubsetOrder(next, subset)).toEqual(next);
          expect(withSubsetOrder(all, [...extra, "not-a-column"]).length).toBe(all.length);
        },
      ),
    );
  });

  it("keeps a list with a repeated id whole", () => {
    expect(withSubsetOrder(["a", "a", "b"], ["a"])).toEqual(["a", "a", "b"]);
  });

  it("moves an id to a place, or by a step, and back again (property)", () => {
    fc.assert(
      fc.property(uniqueIds, fc.nat(), fc.nat(), (ids: readonly string[], from: number, to: number) => {
        const moved = moveTo(ids, from, to);
        expect(moved.toSorted()).toEqual(ids.toSorted());
        const id = ids.at(from % Math.max(ids.length, 1));
        if (id === undefined) return;
        const later = moveBy(ids, id, 1);
        expect(moveBy(later, id, later === ids ? 0 : -1)).toEqual(ids);
      }),
    );
    expect(moveTo([], 0, 1)).toEqual([]);
    expect(moveBy(["a", "b"], "a", -1)).toEqual(["a", "b"]);
    expect(moveBy(["a", "b"], "z", 1)).toEqual(["a", "b"]);
    expect(moveTo(["a", "b", "c"], 0, 9)).toEqual(["b", "c", "a"]);
  });

  it("puts a pinned block back in its first order, newcomers last", () => {
    expect(inInitialOrder(["c", "x", "a"], ["a", "b", "c"])).toEqual(["a", "c", "x"]);
  });
});
