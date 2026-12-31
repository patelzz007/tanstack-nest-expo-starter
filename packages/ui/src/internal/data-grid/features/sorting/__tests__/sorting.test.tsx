import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import {
  compareGridValues,
  gridSortFn,
  sorting,
  useGrid,
  type GridColumnDef,
  type GridFeature,
} from "@repo/ui/internal/data-grid";
import type { Row, SortingState } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import type { GridTableFeatures } from "../../../grid-types";

interface Item {
  readonly id: string;
  readonly name: string | null;
  readonly price: number | null;
  readonly rank?: "low" | "mid" | "high";
}

const RANK = { low: 0, mid: 1, high: 2 };

const items: readonly Item[] = [
  { id: "a", name: "pear", price: null, rank: "high" },
  { id: "b", name: null, price: 3, rank: "low" },
  { id: "c", name: "apple", price: 1 },
  { id: "d", name: "fig", price: 3, rank: "mid" },
];

const columns: readonly GridColumnDef<Item>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "price", header: "Price", meta: { nulls: "first" } },
  {
    id: "rank",
    accessorFn: (item: Item) => item.rank,
    header: "Rank",
    sortFn: gridSortFn((a: "low" | "mid" | "high", b: "low" | "mid" | "high") => RANK[a] - RANK[b]),
  },
  { id: "inverted", accessorFn: (item: Item) => item.price, header: "Inverted", invertSorting: true },
];

/** The ids of a grid's rows, sorted by `order`. */
function sortedIds(order: SortingState, feature: GridFeature = sorting(), data: readonly Item[] = items): readonly string[] {
  const { result } = renderHook(() =>
    useGrid<Item>({
      data,
      columns,
      getRowId: (item: Item) => item.id,
      features: [feature],
      warnings: createMemoryGridWarnings(),
      initialState: { sorting: order },
    }),
  );
  return result.current.table.getRowModel().rows.map((row: Row<GridTableFeatures, Item>) => row.id);
}

describe("sorting", () => {
  it("keeps empty values last in both directions by default", () => {
    expect(sortedIds([{ id: "name", desc: false }])).toEqual(["c", "d", "a", "b"]);
    expect(sortedIds([{ id: "name", desc: true }])).toEqual(["a", "d", "c", "b"]);
  });

  it("puts empty values first for a column that says so, or for a grid that does", () => {
    expect(sortedIds([{ id: "price", desc: false }])).toEqual(["a", "c", "b", "d"]);
    expect(sortedIds([{ id: "price", desc: true }])).toEqual(["a", "b", "d", "c"]);
    expect(sortedIds([{ id: "name", desc: true }], sorting({ nulls: "first" }))).toEqual(["b", "a", "d", "c"]);
  });

  it("keeps the empty values' place on an inverted column", () => {
    expect(sortedIds([{ id: "inverted", desc: false }])).toEqual(["b", "d", "c", "a"]);
  });

  it("sorts by several columns, ties keeping the rows' order", () => {
    expect(
      sortedIds([
        { id: "price", desc: true },
        { id: "name", desc: false },
      ]),
    ).toEqual(["a", "d", "b", "c"]);
    expect(sortedIds([{ id: "price", desc: true }])).toEqual(["a", "b", "d", "c"]);
  });

  it("uses a custom comparator that never sees an empty value", () => {
    expect(sortedIds([{ id: "rank", desc: false }])).toEqual(["b", "d", "a", "c"]);
    expect(sortedIds([{ id: "rank", desc: true }])).toEqual(["a", "d", "b", "c"]);
  });

  it("orders text naturally and without case, in the grid's language", () => {
    const data: readonly Item[] = [
      { id: "x", name: "item 10", price: 1 },
      { id: "y", name: "Item 2", price: 1 },
      { id: "z", name: "item 1", price: 1 },
    ];
    expect(sortedIds([{ id: "name", desc: false }], sorting({ locale: "ms" }), data)).toEqual(["z", "y", "x"]);
  });

  it("compares dates, booleans and bigints by their number", () => {
    const compare = compareGridValues(new Intl.Collator("en"));
    expect(compare(new Date(2027, 0, 2), new Date(2027, 0, 1))).toBe(1);
    expect(compare(false, true)).toBe(-1);
    expect(compare(5n, 5n)).toBe(0);
    expect(compare("a", 1)).toBeNaN();
  });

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

  it("is deterministic: any order of the same rows sorts to the same ids, empty values at the end", () => {
    const item = fc.record({
      name: fc.option(fc.constantFrom("a", "b", "c"), { nil: null }),
      price: fc.option(fc.integer({ min: 0, max: 3 }), { nil: null }),
    });
    fc.assert(
      fc.property(fc.array(item, { maxLength: 12 }), fc.boolean(), (drafts, desc) => {
        const data = drafts.map((draft, index): Item => ({ id: String(index), ...draft }));
        const order: SortingState = [
          { id: "name", desc },
          { id: "price", desc: false },
        ];
        const once = sortedIds(order, sorting(), data);
        const reversed = sortedIds(order, sorting(), data.toReversed());
        const byId = new Map(data.map((row): [string, Item] => [row.id, row]));
        const key = (id: string): string => JSON.stringify([byId.get(id)?.name ?? null, byId.get(id)?.price ?? null]);
        expect(reversed.map(key)).toEqual(once.map(key));
        const names = once.map((id: string) => byId.get(id)?.name ?? null);
        const firstEmpty = names.indexOf(null);
        expect(firstEmpty === -1 || names.slice(firstEmpty).every((name) => name === null)).toBe(true);
      }),
      { numRuns: 40 },
    );
  });
});
