import type { GridAnalyticsGroupRow, GridAnalyticsGroupsResult, GridFilterCondition } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { iso4217CurrencyMinorUnitLookup } from "../../adapters/iso-4217-currency-lookup";
import type { GroupKey } from "../../grouping/group-key";
import { analyticsLines, readAnalyticsTree, topAnalyticsGroups, type AnalyticsLine } from "../analytics-tree";

/** One record. */
interface Sale {
  readonly id: string;
}

const NORTH: GroupKey = { kind: "value", value: "North" };
const SOUTH: GroupKey = { kind: "value", value: "South" };
const WON: GroupKey = { kind: "value", value: "won" };
const north: GridFilterCondition = { kind: "condition", field: "region", operator: "eq", value: "North" };

/** A group row of the wire, closed unless children are given. */
function wireGroup(path: readonly GroupKey[], parts: Partial<GridAnalyticsGroupRow<Sale>> = {}): GridAnalyticsGroupRow<Sale> {
  return {
    key: path.at(-1) ?? NORTH,
    path,
    conditions: [north],
    rowCount: 3,
    childCount: 2,
    aggregates: [{ measure: "amount", aggregator: "sum", value: { kind: "money", currency: "MYR", minor: "12345" } }],
    children: null,
    ...parts,
  };
}

const answer: GridAnalyticsGroupsResult<Sale> = {
  kind: "groups",
  rowCount: 7,
  childCount: 3,
  total: { aggregates: [{ measure: "amount", aggregator: "count", value: { kind: "count", value: 7 } }] },
  idField: "id",
  children: {
    kind: "groups",
    nextCursor: "more",
    groups: [
      wireGroup([NORTH], {
        children: {
          kind: "groups",
          nextCursor: null,
          groups: [wireGroup([NORTH, WON], { children: { kind: "rows", rows: [{ id: "s1" }], nextCursor: "next" } })],
        },
      }),
      wireGroup([SOUTH]),
    ],
  },
};

/** A line's kind and what names it. */
function shape(line: AnalyticsLine<Sale>): string {
  switch (line.kind) {
    case "group":
      return `group ${line.group.id} ${line.expanded ? "open" : "closed"}`;
    case "row":
      return `row ${line.row.id} in ${line.groupId} at ${String(line.depth)}`;
    case "subtotal":
      return `subtotal ${line.group.id}`;
    case "more":
      return `more ${line.groupId} ${String(line.shown)}/${String(line.total)} at ${String(line.depth)}`;
  }
}

describe("the grouped view's tree", () => {
  const tree = readAnalyticsTree(answer, ["region", "status"], iso4217CurrencyMinorUnitLookup);

  it("reads a server's answer with each group's id, field, depth and exact aggregates", () => {
    const [northGroup, southGroup] = topAnalyticsGroups(tree);

    expect(northGroup).toMatchObject({ id: '["vNorth"]', field: "region", depth: 0, rowCount: 3, conditions: [north] });
    expect(northGroup?.aggregates.at(0)?.value).toMatchObject({ kind: "money" });
    expect(southGroup?.children).toBeNull();
    expect(tree.total?.rowCount).toBe(7);
    expect(tree.total?.aggregates).toEqual([{ measure: "amount", aggregator: "count", value: { kind: "count", value: 7 } }]);
  });

  it("names a level it was not told of by no field, and reads an answer without a grand total", () => {
    const bare = readAnalyticsTree({ ...answer, total: null }, [], iso4217CurrencyMinorUnitLookup);

    expect(topAnalyticsGroups(bare).at(0)?.field).toBe("");
    expect(bare.total).toBeNull();
  });

  it("reads what the group filters hid, and nothing hidden when the answer says nothing", () => {
    expect(tree.hidden).toEqual({ groups: 0, rows: 0 });
    const filtered = readAnalyticsTree({ ...answer, hidden: { groups: 2, rows: 9 } }, [], iso4217CurrencyMinorUnitLookup);
    expect(filtered.hidden).toEqual({ groups: 2, rows: 9 });
  });

  it("lists the open groups depth first, with subtotals and where a page ends", () => {
    expect(analyticsLines(tree, { subtotals: true }).map(shape)).toEqual([
      'group ["vNorth"] open',
      'group ["vNorth","vwon"] open',
      'row s1 in ["vNorth","vwon"] at 2',
      'more ["vNorth","vwon"] 1/2 at 2',
      'subtotal ["vNorth","vwon"]',
      'subtotal ["vNorth"]',
      'group ["vSouth"] closed',
      "more [] 2/3 at 0",
    ]);
    expect(analyticsLines(tree, { subtotals: false }).map(shape)).not.toContain('subtotal ["vNorth"]');
  });

  it("lists every record of a view with no level, and no groups", () => {
    const flat = readAnalyticsTree(
      { ...answer, childCount: 1, children: { kind: "rows", rows: [{ id: "s9" }], nextCursor: null } },
      [],
      iso4217CurrencyMinorUnitLookup,
    );

    expect(analyticsLines(flat, { subtotals: true }).map(shape)).toEqual(["row s9 in [] at 0"]);
    expect(topAnalyticsGroups(flat)).toEqual([]);
  });
});
