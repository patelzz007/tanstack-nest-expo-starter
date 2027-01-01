import type { AnalyticsLine, CellScalar, GroupKey } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { viewLines } from "../analytics-view-lines";

interface Item {
  readonly id: string;
  readonly value: CellScalar;
}

const NORTH: GroupKey = { kind: "value", value: "North" };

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
