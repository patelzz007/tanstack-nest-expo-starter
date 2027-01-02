// Which rows a bulk action reaches (spec §5.8 "Bulk selection semantics", owner answer 56). Two different things are
// never the same boolean: rows picked one by one (explicit ids, across pages), and every row the server's query
// matches (a flag tied to the query's identity, with the rows taken back out). Changing the filters or the search
// changes the identity, and that resets the scope. A bulk action on everything matching names the query and the
// exclusions, never a list of loaded rows, and needs a confirmation that shows the count.

import { z } from "zod";

/** How many rows the server says match; `null` when it does not know (cursor paging without a count). */
export const GridMatchingTotalSchema = z.number().int().nonnegative().nullable().catch(null);

/**
 * The rows a person picked, or every matching row but some. `queryKey` is the identity of the query's matching set: a
 * stable key of its filters and search (Phase 1's `gridQueryKey`). Sorting and paging do not change which rows match,
 * so they must not change the key.
 */
export type SelectionScope =
  | { readonly kind: "explicit"; readonly queryKey: string; readonly ids: ReadonlySet<string> }
  | {
      readonly kind: "all-matching";
      readonly queryKey: string;
      readonly excluded: ReadonlySet<string>;
      /** The matching total when everything was selected, floored at the rows known to match. */
      readonly total: number | null;
    };

/** What a bulk action receives: row ids, or the query and its exclusions. Never the loaded rows standing in for all. */
export type GridBulkTarget =
  | { readonly kind: "rows"; readonly rowIds: readonly string[] }
  | {
      readonly kind: "all-matching";
      readonly queryKey: string;
      readonly excludedRowIds: readonly string[];
      readonly count: number | null;
    };

/** What a person must confirm before a bulk action on everything matching: the count they are shown. */
export interface GridBulkConfirmation {
  readonly queryKey: string;
  readonly count: number | null;
}

/** A bulk action ready to run: its target, and the confirmation it needs first (`null` for picked rows). */
export interface GridBulkActionPlan {
  readonly target: GridBulkTarget;
  readonly confirmation: GridBulkConfirmation | null;
}

/** No rows selected, for a query. */
export function createSelectionScope(queryKey: string): SelectionScope {
  return { kind: "explicit", queryKey, ids: new Set() };
}

/** A set with `id` added or removed. */
function withMember(set: ReadonlySet<string>, id: string, member: boolean): ReadonlySet<string> {
  const next = new Set(set);
  if (member) {
    next.add(id);
  } else {
    next.delete(id);
  }
  return next;
}

/** Whether a row is in the scope. */
export function isRowInSelectionScope(scope: SelectionScope, rowId: string): boolean {
  return scope.kind === "explicit" ? scope.ids.has(rowId) : !scope.excluded.has(rowId);
}

/**
 * Selects or deselects rows: a row's checkbox, or the header checkbox over the loaded rows. Selecting loaded rows stays
 * an explicit list; it never turns into "everything matching". Under "everything matching", deselecting excludes.
 */
export function setSelectionScopeRows(scope: SelectionScope, rowIds: readonly string[], selected: boolean): SelectionScope {
  if (scope.kind === "explicit") {
    const ids = rowIds.reduce((set, id) => withMember(set, id, selected), scope.ids);
    return { ...scope, ids };
  }
  const excluded = rowIds.reduce((set, id) => withMember(set, id, !selected), scope.excluded);
  return { ...scope, excluded };
}

/** A row's checkbox: in the scope if it was out, out if it was in. */
export function toggleSelectionScopeRow(scope: SelectionScope, rowId: string): SelectionScope {
  return setSelectionScopeRows(scope, [rowId], !isRowInSelectionScope(scope, rowId));
}

/**
 * "Select all N matching": every row of the query, none excluded. The total is floored at the rows already known to
 * match (the picked ones and the loaded ones), so a stale total never counts fewer rows than were picked.
 */
export function selectAllMatchingInScope(
  scope: SelectionScope,
  options: { readonly total: number | null; readonly loadedRowCount: number },
): SelectionScope {
  const total = GridMatchingTotalSchema.parse(options.total);
  const known = Math.max(scope.kind === "explicit" ? scope.ids.size : 0, options.loadedRowCount);
  return {
    kind: "all-matching",
    queryKey: scope.queryKey,
    excluded: new Set(),
    total: total === null ? null : Math.max(total, known),
  };
}

/** Nothing selected, for the same query. */
export function clearSelectionScope(scope: SelectionScope): SelectionScope {
  return createSelectionScope(scope.queryKey);
}

/**
 * The scope after the query changed: a new identity (other filters or search) resets it; the same identity keeps it, and
 * a fresh total from the server replaces the one "everything matching" counted with.
 */
export function reconcileSelectionScope(
  scope: SelectionScope,
  queryKey: string,
  total?: number | null,
): { readonly scope: SelectionScope; readonly reset: boolean } {
  if (scope.queryKey !== queryKey) {
    return { scope: createSelectionScope(queryKey), reset: true };
  }
  if (scope.kind === "explicit" || total === undefined) {
    return { scope, reset: false };
  }
  return { scope: { ...scope, total: GridMatchingTotalSchema.parse(total) }, reset: false };
}

/** How many rows the scope holds: exact for picked rows, the total less the exclusions for everything matching. */
export function selectionScopeCount(scope: SelectionScope): number | null {
  if (scope.kind === "explicit") {
    return scope.ids.size;
  }
  return scope.total === null ? null : Math.max(0, scope.total - scope.excluded.size);
}

/**
 * The bulk action a scope allows: picked rows go by id and need no confirmation; everything matching goes by query
 * and needs the count confirmed (answer 56). `null` when the scope holds no row.
 */
export function planBulkAction(scope: SelectionScope): GridBulkActionPlan | null {
  const count = selectionScopeCount(scope);
  if (count === 0) {
    return null;
  }
  if (scope.kind === "explicit") {
    return { target: { kind: "rows", rowIds: [...scope.ids] }, confirmation: null };
  }
  return {
    target: { kind: "all-matching", queryKey: scope.queryKey, excludedRowIds: [...scope.excluded], count },
    confirmation: { queryKey: scope.queryKey, count },
  };
}

/**
 * Whether a bulk target may run with this confirmation: picked rows always; everything matching only when the person
 * confirmed the same query and the same count they are about to change.
 */
export function isBulkTargetConfirmed(target: GridBulkTarget, confirmation: GridBulkConfirmation | null): boolean {
  if (target.kind === "rows") {
    return true;
  }
  return confirmation !== null && confirmation.queryKey === target.queryKey && confirmation.count === target.count;
}
