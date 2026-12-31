import { isRowInSelectionScope, planBulkAction } from "@repo/ui-kit-logic";

import { dataTableSelectedCountOf, dataTableSelectionScopeOf, selectedRowIdsOf } from "../data-table-model";

describe("a native table's selection as the shared scope", () => {
  it("holds the ticked rows by id, and counts them", () => {
    const scope = dataTableSelectionScopeOf(false, selectedRowIdsOf({ a: true, b: false, c: true }), 10);

    expect(scope.kind).toBe("explicit");
    expect(isRowInSelectionScope(scope, "a")).toBe(true);
    expect(isRowInSelectionScope(scope, "b")).toBe(false);
    expect(dataTableSelectedCountOf(scope)).toBe(2);
    expect(planBulkAction(scope)?.confirmation).toBeNull();
  });

  it("holds every matching row, whatever was ticked, with the count to confirm", () => {
    const scope = dataTableSelectionScopeOf(true, ["a"], 42);

    expect(scope.kind).toBe("all-matching");
    expect(isRowInSelectionScope(scope, "never-ticked")).toBe(true);
    expect(dataTableSelectedCountOf(scope)).toBe(42);
    expect(planBulkAction(scope)?.confirmation).toEqual({ queryKey: "native-data-table", count: 42 });
  });

  it("holds nothing when nothing is ticked", () => {
    const scope = dataTableSelectionScopeOf(false, [], 3);

    expect(dataTableSelectedCountOf(scope)).toBe(0);
    expect(planBulkAction(scope)).toBeNull();
  });
});
