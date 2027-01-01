// Reconciling saved preferences with the grid's current columns (spec §9: never crash a grid because a saved column
// no longer exists). A column that is saved but gone is dropped with a warning; a filter on such a column is dropped
// with an orphan-filter warning; a column that is new since the save takes its default place. Only duplicate ids in
// the current columns throw (Phase 0 answer 7): they would corrupt selection and editing, so they are a programming
// error, not stored data to recover from.

import { assertUniqueGridColumnIds } from "../ids/grid-ids";
import { isPivotWidthKey } from "../pivot/pivot-widths";
import type { GridWarning } from "../types/grid-warning";
import type { GridColumnLayout, GridPreferences } from "./preferences-document";
import { orphanFilterWarning, unknownColumnWarning } from "./preferences-warnings";

/** Saved preferences that fit the current columns, and what had to be dropped on the way. */
export interface ReconciledGridPreferences {
  /** Every list names current columns only, each once; `columns.order` names every current column. */
  readonly preferences: GridPreferences;
  readonly warnings: readonly GridWarning[];
}

/** The nearest column defined before `index` that the order already holds, or `undefined` when there is none. */
function placedBefore(columnIds: readonly string[], index: number, placed: ReadonlySet<string>): string | undefined {
  return columnIds.slice(0, index).findLast((id) => placed.has(id));
}

/**
 * The saved order without gone columns, with each new column after the column defined just before it (or first,
 * when none before it is placed). An empty saved order becomes the defined order.
 */
function reconcileOrder(saved: readonly string[], columnIds: readonly string[], known: ReadonlySet<string>): string[] {
  const order = saved.filter((id) => known.has(id));
  const placed = new Set(order);
  columnIds.forEach((id, index) => {
    if (placed.has(id)) {
      return;
    }
    const before = placedBefore(columnIds, index, placed);
    order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, id);
    placed.add(id);
  });
  return order;
}

/** A map by column id without the gone columns. Built with `Object.fromEntries`, so any id is only a key. */
function keepKnown<TValue>(record: Readonly<Record<string, TValue>>, known: ReadonlySet<string>): Record<string, TValue> {
  return Object.fromEntries(Object.entries(record).filter(([id]) => known.has(id)));
}

/** Every column id the layout, the sort and the grouping name, each once, in the order they appear. */
function columnsNamed(preferences: GridPreferences): string[] {
  const { order, widths, visibility, pinning } = preferences.columns;
  return [
    ...new Set([
      ...order,
      ...Object.keys(widths),
      ...Object.keys(visibility),
      ...pinning.start,
      ...pinning.end,
      ...preferences.sorting.map((sort) => sort.columnId),
      ...preferences.grouping,
    ]),
  ];
}

/**
 * The preferences fitted to `columnIds`, the grid's current columns in their defined order. Pure: it returns the
 * warnings as values for the caller to report. Throws, through
 * `assertUniqueGridColumnIds`, when `columnIds` repeats an id.
 */
export function reconcileGridPreferences(preferences: GridPreferences, columnIds: readonly string[]): ReconciledGridPreferences {
  assertUniqueGridColumnIds(columnIds);
  const known = new Set(columnIds);
  const isKnown = (id: string): boolean => known.has(id);
  const warnings: GridWarning[] = [
    ...columnsNamed(preferences)
      .filter((id) => !isKnown(id) && !isPivotWidthKey(id))
      .map((id) => unknownColumnWarning(preferences.gridId, id)),
    ...preferences.filters
      .filter((filter) => !isKnown(filter.columnId))
      .map((filter) => orphanFilterWarning(preferences.gridId, filter.columnId)),
  ];
  const { columns } = preferences;
  const reconciledColumns: GridColumnLayout = {
    order: reconcileOrder(columns.order, columnIds, known),
    // A pivot's widths are kept: its columns are its groups', not the table's (pivot-widths.ts).
    widths: Object.fromEntries(Object.entries(columns.widths).filter(([id]) => known.has(id) || isPivotWidthKey(id))),
    visibility: keepKnown(columns.visibility, known),
    pinning: { start: columns.pinning.start.filter(isKnown), end: columns.pinning.end.filter(isKnown) },
  };
  return {
    preferences: {
      ...preferences,
      columns: reconciledColumns,
      sorting: preferences.sorting.filter((sort) => isKnown(sort.columnId)),
      filters: preferences.filters.filter((filter) => isKnown(filter.columnId)),
      grouping: preferences.grouping.filter(isKnown),
    },
    warnings,
  };
}
