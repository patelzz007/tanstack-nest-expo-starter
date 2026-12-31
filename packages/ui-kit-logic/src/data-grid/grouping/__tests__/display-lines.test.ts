import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { GridDecimal } from "../../decimal/decimal";
import { groupDisplayLines, type GroupDisplayLine } from "../flatten";
import {
  ALL_GROUPS_COLLAPSED,
  ALL_GROUPS_EXPANDED,
  GROUP_EXPANSION_LIMITS,
  GroupExpansionSchema,
  groupExpansionPredicate,
  isGroupExpanded,
  toggleGroupExpansion,
  type GroupExpansion,
} from "../group-expansion";
import { groupRows, type GroupLevel } from "../group-rows";

interface Sale {
  readonly region: string;
  readonly product: string;
}

/** North: rows 0 (A), 2 (B); South: row 1 (A). */
const SALES: readonly Sale[] = [
  { region: "North", product: "A" },
  { region: "South", product: "A" },
  { region: "North", product: "B" },
];

const LEVELS: readonly GroupLevel<Sale>[] = [
  { field: "region", key: (sale) => sale.region },
  { field: "product", key: (sale) => sale.product },
];

/** A line as short text: `▾id`, `▸id`, `row n` or `Σid`. */
function show(line: GroupDisplayLine<Sale>): string {
  switch (line.kind) {
    case "group":
      return `${line.expanded ? "▾" : "▸"}${line.node.id}`;
    case "row":
      return `row ${String(line.rowIndex)}@${String(line.depth)}`;
    case "subtotal":
      return `Σ${line.node.id}`;
  }
}

describe("group expansion", () => {
  it("opens every group but the exceptions, or only the exceptions", () => {
    expect(isGroupExpanded(ALL_GROUPS_EXPANDED, "a")).toBe(true);
    expect(isGroupExpanded(ALL_GROUPS_COLLAPSED, "a")).toBe(false);
    expect(isGroupExpanded({ default: "expanded", except: ["a"] }, "a")).toBe(false);
    expect(isGroupExpanded({ default: "collapsed", except: ["a"] }, "a")).toBe(true);
  });

  it("toggles one group and back", () => {
    const closed = toggleGroupExpansion(ALL_GROUPS_EXPANDED, "a");
    expect(closed).toEqual({ default: "expanded", except: ["a"] });
    expect(toggleGroupExpansion(closed, "a")).toEqual(ALL_GROUPS_EXPANDED);
  });

  it("keeps at most the newest exceptions", () => {
    const full: GroupExpansion = {
      default: "expanded",
      except: Array.from({ length: GROUP_EXPANSION_LIMITS.maxExceptions }, (_, index) => `g${String(index)}`),
    };
    const next = toggleGroupExpansion(full, "new");
    expect(next.except).toHaveLength(GROUP_EXPANSION_LIMITS.maxExceptions);
    expect(next.except.at(-1)).toBe("new");
    expect(next.except.at(0)).toBe("g1");
  });

  it("agrees with the fast predicate for every id", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<"expanded" | "collapsed">("expanded", "collapsed"),
        fc.uniqueArray(fc.constantFrom("a", "b", "c", "d")),
        fc.constantFrom("a", "b", "c", "d", "e"),
        (mode, except, id) => {
          const expansion: GroupExpansion = { default: mode, except };
          expect(groupExpansionPredicate(expansion)(id)).toBe(isGroupExpanded(expansion, id));
        },
      ),
    );
  });

  it("parses a saved expansion and refuses one past its bounds", () => {
    expect(GroupExpansionSchema.safeParse({ default: "collapsed", except: ['["vNorth"]'] }).success).toBe(true);
    expect(GroupExpansionSchema.safeParse({ default: "open", except: [] }).success).toBe(false);
    expect(GroupExpansionSchema.safeParse({ default: "expanded", except: ["x".repeat(10_001)] }).success).toBe(false);
  });
});

describe("groupDisplayLines", () => {
  const { groups } = groupRows(SALES, { levels: LEVELS });

  it("lists every header and row when every group is open", () => {
    expect(groupDisplayLines(groups, groupExpansionPredicate(ALL_GROUPS_EXPANDED)).map(show)).toEqual([
      '▾["vNorth"]',
      '▾["vNorth","vA"]',
      "row 0@2",
      '▾["vNorth","vB"]',
      "row 2@2",
      '▾["vSouth"]',
      '▾["vSouth","vA"]',
      "row 1@2",
    ]);
  });

  it("closes each open group with a subtotal line when asked, after its children", () => {
    const lines = groupDisplayLines(groups, groupExpansionPredicate({ default: "expanded", except: ['["vSouth"]'] }), {
      subtotals: true,
    });
    expect(lines.map(show)).toEqual([
      '▾["vNorth"]',
      '▾["vNorth","vA"]',
      "row 0@2",
      'Σ["vNorth","vA"]',
      '▾["vNorth","vB"]',
      "row 2@2",
      'Σ["vNorth","vB"]',
      'Σ["vNorth"]',
      '▸["vSouth"]',
    ]);
  });

  it("lists no rows under a group whose child groups a filter hid, when it knows the levels", () => {
    const hidden = groupRows(SALES, {
      levels: LEVELS,
      measures: [
        { measure: { id: "n", kind: "category", read: (sale) => sale.product }, aggregations: [{ aggregator: "count" }] },
      ],
      having: [{ measure: "n", aggregator: "count", operator: "gt", value: GridDecimal.fromBigInt(5n) }],
    });
    const open = groupExpansionPredicate(ALL_GROUPS_EXPANDED);
    expect(groupDisplayLines(hidden.groups, open, { levels: 2 }).map(show)).toEqual(['▾["vNorth"]', '▾["vSouth"]']);
    expect(groupDisplayLines(hidden.groups, open).map(show)).toEqual([
      '▾["vNorth"]',
      "row 0@1",
      "row 2@1",
      '▾["vSouth"]',
      "row 1@1",
    ]);
    expect(groupDisplayLines(groups, open, { levels: 2 }).map(show)).toHaveLength(8);
  });

  it("shows only the top headers when every group is closed", () => {
    expect(groupDisplayLines(groups, groupExpansionPredicate(ALL_GROUPS_COLLAPSED), { subtotals: true }).map(show)).toEqual([
      '▸["vNorth"]',
      '▸["vSouth"]',
    ]);
  });
});
