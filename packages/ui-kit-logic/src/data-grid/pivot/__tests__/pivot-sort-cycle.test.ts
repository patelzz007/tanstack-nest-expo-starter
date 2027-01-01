import { describe, expect, it } from "vite-plus/test";

import type { PivotDimension } from "../pivot-config";
import {
  nextPivotKeySort,
  nextPivotValueSort,
  pivotKeySortState,
  pivotValueSortState,
  withPivotSort,
  type PivotDimensionSort,
} from "../pivot-sort-cycle";

/** An axis of `fields`, each ordered by `sort`. */
function axis(sort: PivotDimensionSort, fields: readonly string[] = ["region", "product"]): PivotDimension[] {
  return fields.map((field: string): PivotDimension => ({ field, sort, ensureKeys: [] }));
}

const KEY_ASC: PivotDimensionSort = { by: "key", direction: "asc", nulls: "last" };
const KEY_DESC: PivotDimensionSort = { by: "key", direction: "desc", nulls: "last" };
const SUM_DESC: PivotDimensionSort = { by: "value", value: "amount", aggregator: "sum", direction: "desc" };
const SUM_ASC: PivotDimensionSort = { by: "value", value: "amount", aggregator: "sum", direction: "asc" };

describe("the pivot's header sorting", () => {
  it("cycles the key order ascending, descending, ascending", () => {
    expect(pivotKeySortState(axis(KEY_ASC))).toBe("ascending");
    expect(nextPivotKeySort(axis(KEY_ASC))).toEqual(KEY_DESC);
    expect(pivotKeySortState(axis(KEY_DESC))).toBe("descending");
    expect(nextPivotKeySort(axis(KEY_DESC))).toEqual(KEY_ASC);
    expect(pivotKeySortState(axis(SUM_DESC))).toBe("none");
    expect(pivotKeySortState([])).toBe("none");
    expect(nextPivotKeySort(axis({ by: "first-seen" }))).toEqual(KEY_ASC);
  });

  it("cycles a value's order descending, ascending, then back to key order", () => {
    expect(pivotValueSortState(axis(KEY_ASC), "amount", "sum")).toBe("none");
    expect(nextPivotValueSort(axis(KEY_ASC), "amount", "sum")).toEqual(SUM_DESC);
    expect(pivotValueSortState(axis(SUM_DESC), "amount", "sum")).toBe("descending");
    expect(nextPivotValueSort(axis(SUM_DESC), "amount", "sum")).toEqual(SUM_ASC);
    expect(pivotValueSortState(axis(SUM_ASC), "amount", "sum")).toBe("ascending");
    expect(nextPivotValueSort(axis(SUM_ASC), "amount", "sum")).toEqual(KEY_ASC);
    expect(pivotValueSortState(axis(SUM_ASC), "amount", "count")).toBe("none");
    expect(pivotValueSortState(axis(SUM_ASC), "quantity", "sum")).toBe("none");
  });

  it("orders every level of the axis", () => {
    expect(withPivotSort(axis(KEY_ASC), SUM_DESC).map((dimension) => dimension.sort)).toEqual([SUM_DESC, SUM_DESC]);
  });
});
