import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  clearSelectionScope,
  createSelectionScope,
  isBulkTargetConfirmed,
  isRowInSelectionScope,
  planBulkAction,
  reconcileSelectionScope,
  selectAllMatchingInScope,
  selectionScopeCount,
  setSelectionScopeRows,
  toggleSelectionScopeRow,
  type SelectionScope,
} from "../selection-scope";
import { ids } from "./selection-test-kit";

const loaded = ids("row-", 20);

describe("picked rows", () => {
  it("starts empty and offers no bulk action", () => {
    const scope = createSelectionScope("q1");
    expect(selectionScopeCount(scope)).toBe(0);
    expect(planBulkAction(scope)).toBeNull();
  });

  it("toggles one row in and out", () => {
    const once = toggleSelectionScopeRow(createSelectionScope("q1"), "row-1");
    expect(isRowInSelectionScope(once, "row-1")).toBe(true);
    expect(isRowInSelectionScope(toggleSelectionScopeRow(once, "row-1"), "row-1")).toBe(false);
  });

  it("selecting the 20 loaded rows of 20,000 matching acts on those 20 ids, never on everything", () => {
    const scope = setSelectionScopeRows(createSelectionScope("q1"), loaded, true);
    const plan = planBulkAction(reconcileSelectionScope(scope, "q1", 20_000).scope);
    expect(plan).toEqual({ target: { kind: "rows", rowIds: loaded }, confirmation: null });
    expect(plan === null ? false : isBulkTargetConfirmed(plan.target, null)).toBe(true);
  });

  it("deselects rows and clears", () => {
    const scope = setSelectionScopeRows(setSelectionScopeRows(createSelectionScope("q1"), loaded, true), ["row-0"], false);
    expect(selectionScopeCount(scope)).toBe(19);
    expect(selectionScopeCount(clearSelectionScope(scope))).toBe(0);
    expect(clearSelectionScope(scope).queryKey).toBe("q1");
  });
});

describe("everything matching", () => {
  const all = selectAllMatchingInScope(createSelectionScope("q1"), { total: 20_000, loadedRowCount: 20 });

  it("counts the server's total less the rows taken back out", () => {
    expect(selectionScopeCount(all)).toBe(20_000);
    const less = toggleSelectionScopeRow(setSelectionScopeRows(all, ["row-1", "row-2"], false), "row-3");
    expect(selectionScopeCount(less)).toBe(19_997);
    expect(isRowInSelectionScope(less, "row-1")).toBe(false);
    expect(isRowInSelectionScope(less, "row-4")).toBe(true);
    expect(selectionScopeCount(setSelectionScopeRows(less, ["row-1"], true))).toBe(19_998);
  });

  it("asks for the count to be confirmed, and runs on the query and its exclusions", () => {
    const less = toggleSelectionScopeRow(all, "row-7");
    const plan = planBulkAction(less);
    expect(plan).toEqual({
      target: { kind: "all-matching", queryKey: "q1", excludedRowIds: ["row-7"], count: 19_999 },
      confirmation: { queryKey: "q1", count: 19_999 },
    });
    if (plan === null) {
      throw new Error("expected a plan");
    }
    expect(isBulkTargetConfirmed(plan.target, plan.confirmation)).toBe(true);
    expect(isBulkTargetConfirmed(plan.target, null)).toBe(false);
    expect(isBulkTargetConfirmed(plan.target, { queryKey: "q1", count: 20_000 })).toBe(false);
    expect(isBulkTargetConfirmed(plan.target, { queryKey: "q2", count: 19_999 })).toBe(false);
  });

  it("never counts fewer rows than were picked or loaded, even with a stale total", () => {
    const picked = setSelectionScopeRows(createSelectionScope("q1"), loaded, true);
    expect(selectionScopeCount(selectAllMatchingInScope(picked, { total: 5, loadedRowCount: 20 }))).toBe(20);
    expect(selectionScopeCount(selectAllMatchingInScope(createSelectionScope("q1"), { total: 3, loadedRowCount: 8 }))).toBe(8);
    expect(selectionScopeCount(selectAllMatchingInScope(all, { total: 10, loadedRowCount: 2 }))).toBe(10);
  });

  it("reads an unknown or invalid total as unknown, and still confirms before acting", () => {
    const unknown = selectAllMatchingInScope(createSelectionScope("q1"), { total: null, loadedRowCount: 20 });
    expect(selectionScopeCount(unknown)).toBeNull();
    expect(planBulkAction(unknown)?.confirmation).toEqual({ queryKey: "q1", count: null });
    const invalid = selectAllMatchingInScope(createSelectionScope("q1"), { total: -4, loadedRowCount: 0 });
    expect(selectionScopeCount(invalid)).toBeNull();
  });

  it("offers nothing once every matching row is excluded", () => {
    const one = selectAllMatchingInScope(createSelectionScope("q1"), { total: 1, loadedRowCount: 1 });
    expect(planBulkAction(toggleSelectionScopeRow(one, "row-0"))).toBeNull();
  });
});

describe("a change of query", () => {
  it("resets the scope when the filters or the search change", () => {
    const all = selectAllMatchingInScope(createSelectionScope("q1"), { total: 50, loadedRowCount: 10 });
    const result = reconcileSelectionScope(all, "q2", 30);
    expect(result.reset).toBe(true);
    expect(result.scope).toEqual({ kind: "explicit", queryKey: "q2", ids: new Set() });
  });

  it("keeps the scope for the same query, and takes the server's new total", () => {
    const all = selectAllMatchingInScope(createSelectionScope("q1"), { total: 50, loadedRowCount: 10 });
    expect(reconcileSelectionScope(all, "q1")).toEqual({ scope: all, reset: false });
    expect(selectionScopeCount(reconcileSelectionScope(all, "q1", 70).scope)).toBe(70);
    const picked = toggleSelectionScopeRow(createSelectionScope("q1"), "a");
    expect(reconcileSelectionScope(picked, "q1", 70)).toEqual({ scope: picked, reset: false });
  });
});

type ScopeOperation =
  | { readonly type: "toggle"; readonly row: number }
  | { readonly type: "set"; readonly rows: readonly number[]; readonly selected: boolean }
  | { readonly type: "all"; readonly total: number | null; readonly loaded: number }
  | { readonly type: "clear" }
  | { readonly type: "query"; readonly key: number; readonly total: number | null };

const scopeOperation: fc.Arbitrary<ScopeOperation> = fc.oneof(
  fc.nat({ max: 40 }).map((row): ScopeOperation => ({ type: "toggle", row })),
  fc
    .record({ rows: fc.array(fc.nat({ max: 40 }), { maxLength: 25 }), selected: fc.boolean() })
    .map((value): ScopeOperation => ({ type: "set", ...value })),
  fc
    .record({ total: fc.option(fc.nat({ max: 100 }), { nil: null }), loaded: fc.nat({ max: 25 }) })
    .map((value): ScopeOperation => ({ type: "all", ...value })),
  fc.constant<ScopeOperation>({ type: "clear" }),
  fc
    .record({ key: fc.nat({ max: 2 }), total: fc.option(fc.nat({ max: 100 }), { nil: null }) })
    .map((value): ScopeOperation => ({ type: "query", ...value })),
);

describe("selection scope properties", () => {
  it("never counts below the picked rows when everything matching is selected, and resets on a new query", () => {
    fc.assert(
      fc.property(fc.array(scopeOperation, { maxLength: 60 }), (operations): void => {
        let scope: SelectionScope = createSelectionScope("q0");
        for (const op of operations) {
          const before = scope;
          if (op.type === "toggle") {
            scope = toggleSelectionScopeRow(scope, `row-${String(op.row)}`);
          } else if (op.type === "set") {
            scope = setSelectionScopeRows(
              scope,
              op.rows.map((row) => `row-${String(row)}`),
              op.selected,
            );
          } else if (op.type === "all") {
            scope = selectAllMatchingInScope(scope, { total: op.total, loadedRowCount: op.loaded });
            const picked = before.kind === "explicit" ? before.ids.size : 0;
            const count = selectionScopeCount(scope);
            expect(count === null || count >= Math.max(picked, op.loaded)).toBe(true);
          } else if (op.type === "clear") {
            scope = clearSelectionScope(scope);
          } else {
            const key = `q${String(op.key)}`;
            const result = reconcileSelectionScope(scope, key, op.total);
            expect(result.reset).toBe(before.queryKey !== key);
            if (result.reset) {
              expect(selectionScopeCount(result.scope)).toBe(0);
            }
            scope = result.scope;
          }
          const count = selectionScopeCount(scope);
          expect(count === null || count >= 0).toBe(true);
          expect(scope.kind !== "all-matching" || scope.total === null || (count ?? 0) <= scope.total).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});
