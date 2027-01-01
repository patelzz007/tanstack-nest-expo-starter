import type { AnalyticsLine, CellScalar, GroupKey } from "@repo/ui-kit-logic";
import type { GroupLevelSort } from "@repo/ui/internal/data-grid/features/analytics/analytics-state";
import { describe, expect, it } from "vite-plus/test";

import { localGroupCondition, ownLevelSort, viewLines } from "../analytics-view-lines";

interface Item {
  readonly id: string;
  readonly value: CellScalar;
}

const NORTH: GroupKey = { kind: "value", value: "North" };

/** An item's value. */
function read(item: Item): CellScalar {
  return item.value;
}

describe("localGroupCondition", () => {
  const condition = localGroupCondition(read);

  it("names the group without a value by isEmpty", () => {
    expect(condition("region", { kind: "null" }, undefined)).toEqual({ kind: "condition", field: "region", operator: "isEmpty" });
    expect(condition("region", { kind: "empty" }, { id: "1", value: "" })).toMatchObject({ operator: "isEmpty" });
  });

  it("compares with the row's own value, or the key's text when there is no row or no scalar", () => {
    expect(condition("count", { kind: "value", value: "3" }, { id: "1", value: 3 })).toEqual({
      kind: "condition",
      field: "count",
      operator: "eq",
      value: 3,
    });
    expect(condition("done", { kind: "value", value: "true" }, { id: "1", value: true })).toMatchObject({ value: true });
    expect(condition("region", NORTH, undefined)).toMatchObject({ value: "North" });
    expect(condition("region", NORTH, { id: "1", value: null })).toMatchObject({ value: "North" });
  });
});

describe("viewLines", () => {
  it("draws each record as the table's row, and leaves out a record the table does not hold", () => {
    const lines: AnalyticsLine<Item>[] = [
      { kind: "row", row: { id: "1", value: 1 }, depth: 1, path: [NORTH], groupId: "g" },
      { kind: "row", row: { id: "2", value: 2 }, depth: 1, path: [NORTH], groupId: "g" },
      { kind: "more", path: [NORTH], groupId: "g", depth: 1, shown: 2, total: 9 },
    ];
    const rows = new Map([["1", "row-1"]]);
    expect(viewLines(lines, (item: Item) => rows.get(item.id))).toEqual([
      { kind: "row", row: "row-1", depth: 1, path: [NORTH], groupId: "g" },
      { kind: "more", path: [NORTH], groupId: "g", depth: 1, shown: 2, total: 9 },
    ]);
  });
});

describe("ownLevelSort", () => {
  const amount = { id: "amount", field: "amount", aggregations: ["sum", "median"] };

  it("orders by key, or by an aggregate a server computes too, and by nothing otherwise", () => {
    expect(ownLevelSort(undefined, [amount])).toEqual([]);
    expect(ownLevelSort({ column: "region" }, [amount])).toEqual([]);
    expect(ownLevelSort({ column: "region", sort: { by: "key", direction: "desc" } }, [amount])).toEqual([
      { by: "key", direction: "desc", nulls: "last" },
    ]);
    const bySum: GroupLevelSort = { by: "aggregate", column: "amount", aggregator: "sum", direction: "asc" };
    expect(ownLevelSort({ column: "region", sort: bySum }, [amount])).toEqual([
      { by: "aggregate", measure: "amount", aggregator: "sum", direction: "asc", nulls: "last" },
    ]);
    expect(ownLevelSort({ column: "region", sort: { ...bySum, aggregator: "median" } }, [amount])).toEqual([]);
    expect(ownLevelSort({ column: "region", sort: { ...bySum, aggregator: "average" } }, [amount])).toEqual([]);
    expect(ownLevelSort({ column: "region", sort: { ...bySum, column: "price" } }, [amount])).toEqual([]);
  });
});
