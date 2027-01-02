import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_MAX_SET_VALUES,
  type GridFilterCondition,
  type GridFilterGroup,
  type GridMatch,
} from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { GroupKey } from "../../grouping/group-key";
import { gridQueryKey } from "../../query/grid-query-key";
import {
  analyticsGroupCheck,
  analyticsSelectionCount,
  analyticsSelectionKey,
  analyticsSelectionTarget,
  emptyAnalyticsSelection,
  isAnalyticsRowSelected,
  toggleAnalyticsGroup,
  toggleAnalyticsRow,
  type AnalyticsSelection,
  type AnalyticsSelectionGroup,
} from "../analytics-selection";

const NORTH: GroupKey = { kind: "value", value: "North" };
const SOUTH: GroupKey = { kind: "value", value: "South" };
const WON: GroupKey = { kind: "value", value: "won" };
const LOST: GroupKey = { kind: "value", value: "lost" };

const isNorth: GridFilterCondition = { kind: "condition", field: "region", operator: "eq", value: "North" };
const isSouth: GridFilterCondition = { kind: "condition", field: "region", operator: "eq", value: "South" };
const isWon: GridFilterCondition = { kind: "condition", field: "status", operator: "eq", value: "won" };
const noStatus: GridFilterCondition = { kind: "condition", field: "status", operator: "isEmpty" };

const root: AnalyticsSelectionGroup = { path: [], conditions: [], rowCount: 10 };
const north: AnalyticsSelectionGroup = { path: [NORTH], conditions: [isNorth], rowCount: 6 };
const south: AnalyticsSelectionGroup = { path: [SOUTH], conditions: [isSouth], rowCount: 4 };
const northWon: AnalyticsSelectionGroup = { path: [NORTH, WON], conditions: [isNorth, isWon], rowCount: 4 };
const northLost: AnalyticsSelectionGroup = { path: [NORTH, LOST], conditions: [isNorth, noStatus], rowCount: 2 };

const match: GridMatch = { filter: null, search: "" };
const start: AnalyticsSelection = emptyAnalyticsSelection("key");

/** The filter of a selection's target, which must be a query. */
function filterOf(selection: AnalyticsSelection, on: GridMatch = match): GridFilterGroup | null {
  const target = analyticsSelectionTarget(selection, on, "id");
  if (target === null || !target.ok || target.value.kind !== "all-matching") throw new Error("Not a query");
  return target.value.filter;
}

describe("selection in a grouped view", () => {
  it("is keyed by the query's identity and the grouping", () => {
    expect(analyticsSelectionKey(match, ["region"])).toBe(`${gridQueryKey(match)}|levels:["region"]`);
    expect(analyticsSelectionKey(match, ["region"])).not.toBe(analyticsSelectionKey(match, ["status"]));
  });

  it("picks a whole group, closed or not, and counts its records", () => {
    const picked = toggleAnalyticsGroup(start, north);

    expect(analyticsGroupCheck(picked, [NORTH])).toBe("checked");
    expect(analyticsGroupCheck(picked, [NORTH, WON])).toBe("checked");
    expect(analyticsGroupCheck(picked, [SOUTH])).toBe("unchecked");
    expect(isAnalyticsRowSelected(picked, "s1", [NORTH, WON])).toBe(true);
    expect(analyticsSelectionCount(picked)).toBe(6);
    expect(analyticsGroupCheck(picked, [])).toBe("mixed");
  });

  it("takes a subgroup and a record back out, which leaves the group mixed, and counts exactly", () => {
    const picked = toggleAnalyticsRow(toggleAnalyticsGroup(toggleAnalyticsGroup(start, north), northLost), "s1", [NORTH, WON]);

    expect(analyticsGroupCheck(picked, [NORTH])).toBe("mixed");
    expect(analyticsGroupCheck(picked, [NORTH, LOST])).toBe("unchecked");
    expect(analyticsGroupCheck(picked, [NORTH, WON])).toBe("mixed");
    expect(isAnalyticsRowSelected(picked, "s1", [NORTH, WON])).toBe(false);
    expect(analyticsSelectionCount(picked)).toBe(3);
  });

  it("picks a mixed group whole, and unticks a checked one, keeping no decision its context already says", () => {
    const mixed = toggleAnalyticsGroup(toggleAnalyticsGroup(start, north), northLost);
    const whole = toggleAnalyticsGroup(mixed, north);
    expect(analyticsGroupCheck(whole, [NORTH])).toBe("checked");
    expect(whole.groups.size).toBe(1);

    const withRow = toggleAnalyticsGroup(toggleAnalyticsRow(start, "s1", [NORTH, WON]), north);
    expect(withRow.rows.size).toBe(0);
    expect(toggleAnalyticsGroup(toggleAnalyticsRow(start, "r1", [SOUTH]), north).rows.size).toBe(1);
    expect(analyticsSelectionCount(withRow)).toBe(6);

    const none = toggleAnalyticsGroup(whole, north);
    expect(none.groups.size).toBe(0);
    expect(analyticsSelectionTarget(none, match, "id")).toBeNull();
  });

  it("picks a subgroup inside one taken out, and a record twice comes back to nothing", () => {
    const again = toggleAnalyticsGroup(toggleAnalyticsGroup(toggleAnalyticsGroup(start, root), north), northWon);
    expect(analyticsSelectionCount(again)).toBe(8);
    expect(isAnalyticsRowSelected(again, "x", [NORTH, LOST])).toBe(false);

    const twice = toggleAnalyticsRow(toggleAnalyticsRow(start, "r1", [SOUTH]), "r1", [SOUTH]);
    expect(twice.rows.size).toBe(0);
  });

  it("acts on picked records alone by id", () => {
    const picked = toggleAnalyticsRow(toggleAnalyticsRow(start, "r1", [SOUTH]), "r2", [NORTH, WON]);

    expect(analyticsSelectionTarget(picked, match, "id")).toEqual({ ok: true, value: { kind: "rows", rowIds: ["r1", "r2"] } });
  });

  it("acts on picked groups by query: the grid's filter, their conditions, the groups taken out, the picked records", () => {
    const base: GridFilterGroup = { kind: "group", combinator: "and", children: [{ ...isWon, field: "active", value: true }] };
    const selection = toggleAnalyticsRow(
      toggleAnalyticsRow(toggleAnalyticsGroup(toggleAnalyticsGroup(start, north), northWon), "r9", [SOUTH]),
      "r1",
      [NORTH, LOST],
    );
    const target = analyticsSelectionTarget(selection, { filter: base, search: "acme" }, "id");

    expect(target).toEqual({
      ok: true,
      value: {
        kind: "all-matching",
        queryKey: expect.any(String),
        excludedRowIds: ["r1"],
        count: 2 - 1 + 1,
        search: "acme",
        filter: {
          kind: "group",
          combinator: "and",
          children: [
            { ...isWon, field: "active", value: true },
            {
              kind: "group",
              combinator: "or",
              children: [
                { kind: "group", combinator: "and", children: [isNorth, { ...isWon, operator: "neq" }] },
                { kind: "condition", field: "id", operator: "in", values: ["r9"] },
              ],
            },
          ],
        },
      },
    });
  });

  it("nests a grid filter that joins by or, negates emptiness, and acts on everything with no filter at all", () => {
    const anyOf: GridFilterGroup = { kind: "group", combinator: "or", children: [isNorth, isSouth] };
    const outLost = toggleAnalyticsGroup(toggleAnalyticsGroup(start, north), northLost);
    expect(filterOf(outLost, { filter: anyOf, search: "" })?.children).toEqual([
      anyOf,
      isNorth,
      { ...noStatus, operator: "isNotEmpty" },
    ]);

    expect(filterOf(toggleAnalyticsGroup(start, root))).toBeNull();
    expect(filterOf(toggleAnalyticsGroup(start, root), { filter: anyOf, search: "" })).toEqual({
      kind: "group",
      combinator: "and",
      children: [anyOf],
    });
    expect(filterOf(toggleAnalyticsGroup(toggleAnalyticsGroup(start, root), south))?.children).toEqual([
      { ...isSouth, operator: "neq" },
    ]);
  });

  it("joins the conditions a subgroup adds with or when it is taken out two levels down", () => {
    const deep: AnalyticsSelectionGroup = { path: [NORTH, WON, SOUTH], conditions: [isNorth, isWon, isSouth], rowCount: 1 };
    const selection = toggleAnalyticsGroup(toggleAnalyticsGroup(start, north), deep);

    expect(filterOf(selection)?.children).toEqual([
      isNorth,
      {
        kind: "group",
        combinator: "or",
        children: [
          { ...isWon, operator: "neq" },
          { ...isSouth, operator: "neq" },
        ],
      },
    ]);
  });

  it("refuses a selection no query can carry rather than act on more", () => {
    const many = Array.from({ length: GRID_FILTER_MAX_CHILDREN + 1 }, (_, index: number): AnalyticsSelectionGroup => ({
      path: [{ kind: "value", value: String(index) }],
      conditions: [{ ...isNorth, value: String(index) }],
      rowCount: 1,
    }));
    const wide = many.reduce(toggleAnalyticsGroup, start);
    expect(analyticsSelectionTarget(wide, match, "id")).toMatchObject({ ok: false, error: { code: "too-complex" } });

    const ids = Array.from({ length: GRID_MAX_SET_VALUES + 1 }, (_, index: number): string => `r${String(index)}`);
    const picks = ids.reduce(
      (selection: AnalyticsSelection, id: string): AnalyticsSelection => toggleAnalyticsRow(selection, id, [SOUTH]),
      toggleAnalyticsGroup(start, north),
    );
    expect(analyticsSelectionTarget(picks, match, "id")).toMatchObject({ ok: false });

    const ranged: AnalyticsSelectionGroup = {
      path: [NORTH, LOST],
      conditions: [isNorth, { kind: "condition", field: "score", operator: "gt", value: 1 }],
      rowCount: 1,
    };
    const unsayable = toggleAnalyticsGroup(toggleAnalyticsGroup(start, north), ranged);
    expect(analyticsSelectionTarget(unsayable, match, "id")).toMatchObject({ ok: false });
    const sameConditions = toggleAnalyticsGroup(toggleAnalyticsGroup(start, north), { ...northLost, conditions: [isNorth] });
    expect(analyticsSelectionTarget(sameConditions, match, "id")).toMatchObject({ ok: false });
  });

  it("never counts below nothing", () => {
    const out = toggleAnalyticsGroup(toggleAnalyticsGroup(start, { ...north, rowCount: 1 }), { ...northWon, rowCount: 5 });
    expect(analyticsSelectionCount(out)).toBe(0);
  });
});
