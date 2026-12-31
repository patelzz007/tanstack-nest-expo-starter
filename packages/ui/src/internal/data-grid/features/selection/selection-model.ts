// The seam between the DataTable's selection UI and the selection-scope domain (spec §5.8, answer 56). The slice is
// Phase 1's `GridRowSelection`, a `SelectionScope` from `@repo/ui-kit-logic`: picked ids, or every row a query matches
// minus the excluded ones, tied to the query's key (`gridQueryKey`). The UI only changes it through a
// `GridSelectionModel`, and `selectionScopeModel` is that model over the domain's functions, so the rules live in one
// place.
//
// A selection made before the grid knows its query (an initial state, a cleared selection) carries the unbound key
// `UNBOUND_QUERY_KEY`. Reconciling adopts the current query for it instead of resetting it, so `initialState`'s picks
// survive the first render; the DataTable resets it like any other when the filters or the search change.

import type { GridFilterGroup } from "@repo/contracts";
import {
  createSelectionScope,
  type GridBulkConfirmation,
  type GridRecordTarget,
  type GridRowSelection,
  gridRowsTarget,
  isRowInSelectionScope,
  planBulkAction,
  reconcileSelectionScope,
  selectAllMatchingInScope,
  selectionScopeCount,
  setSelectionScopeRows,
} from "@repo/ui-kit-logic";

/** What a bulk action receives: row ids, or the query and its exclusions. Never the loaded rows standing in for all. */
export type GridBulkTarget = GridRecordTarget;

/** What "every matching row" means to the server: the query's filter and search. */
export interface GridMatchingQuery {
  readonly filter: GridFilterGroup | null;
  readonly search: string;
}

/** A bulk action ready to run: its target, and the count to confirm first (`null` for picked rows). */
export interface GridBulkActionPlan {
  readonly target: GridBulkTarget;
  readonly confirmation: GridBulkConfirmation | null;
}

/** The operations the selection UI needs. Each is pure: a selection in, a selection out. */
export interface GridSelectionModel {
  isSelected(selection: GridRowSelection, rowId: string): boolean;
  setRows(selection: GridRowSelection, rowIds: readonly string[], selected: boolean): GridRowSelection;
  /** "Select all N matching": every row of the query, none excluded, the total floored at the rows known to match. */
  selectAllMatching(
    selection: GridRowSelection,
    options: { readonly queryKey: string; readonly total: number | null; readonly loadedRowCount: number },
  ): GridRowSelection;
  /** Nothing selected, bound to no query until it is next reconciled. */
  clear(): GridRowSelection;
  /** The selection once the query is `queryKey` with `total` matches: another query's selection is reset. */
  reconcile(selection: GridRowSelection, queryKey: string, total: number | null): GridRowSelection;
  count(selection: GridRowSelection): number | null;
  /** The bulk target of a selection and the count to confirm, or `null` when nothing is selected. */
  plan(selection: GridRowSelection, query: GridMatchingQuery): GridBulkActionPlan | null;
}

/** The key of a selection made before the grid knew its query. */
export const UNBOUND_QUERY_KEY = "";

/** The selection bound to `queryKey` when it was made before the grid knew its query. */
function boundTo(selection: GridRowSelection, queryKey: string): GridRowSelection {
  return selection.queryKey === UNBOUND_QUERY_KEY ? { ...selection, queryKey } : selection;
}

/** Whether a reconciled scope says the same as the one it came from: then the old object is kept, and no listener runs. */
function sameScope(before: GridRowSelection, after: GridRowSelection): boolean {
  if (before.kind === "explicit" && after.kind === "explicit") return before.ids === after.ids;
  if (before.kind === "all-matching" && after.kind === "all-matching") {
    return before.excluded === after.excluded && before.total === after.total;
  }
  return false;
}

/** The selection-scope domain of `@repo/ui-kit-logic`, as the selection UI calls it. */
export const selectionScopeModel: GridSelectionModel = {
  isSelected: isRowInSelectionScope,
  setRows: setSelectionScopeRows,
  selectAllMatching: (selection, { queryKey, total, loadedRowCount }): GridRowSelection =>
    selectAllMatchingInScope(reconcileSelectionScope(boundTo(selection, queryKey), queryKey).scope, { total, loadedRowCount }),
  clear: (): GridRowSelection => createSelectionScope(UNBOUND_QUERY_KEY),
  reconcile: (selection: GridRowSelection, queryKey: string, total: number | null): GridRowSelection => {
    const next = reconcileSelectionScope(boundTo(selection, queryKey), queryKey, total).scope;
    return sameScope(selection, next) ? selection : next;
  },
  count: selectionScopeCount,
  plan: (selection: GridRowSelection, query: GridMatchingQuery): GridBulkActionPlan | null => {
    const plan = planBulkAction(selection);
    if (plan === null) return null;
    // The domain names the query by its key; the server also needs its filter and search to find the rows.
    const target: GridRecordTarget =
      plan.target.kind === "rows"
        ? gridRowsTarget(plan.target.rowIds)
        : { ...plan.target, filter: query.filter, search: query.search };
    return { target, confirmation: plan.confirmation };
  },
};
