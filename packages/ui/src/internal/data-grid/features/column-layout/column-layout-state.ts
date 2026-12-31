// A column layout: the four slices that say which columns show, in what order, how wide and where pinned. A preset
// names some of them; applying it writes those and keeps the others. Comparing layouts ignores the key order of the
// visibility and sizing records, so a layout read back from storage still matches.

import type { GridState } from "../../grid-state";

/** The slices a column layout is made of. */
export type GridColumnLayoutKey = "columnVisibility" | "columnOrder" | "columnSizing" | "columnPinning";

/** The layout slices, in a fixed order. */
export const GRID_COLUMN_LAYOUT_KEYS: readonly GridColumnLayoutKey[] = [
  "columnVisibility",
  "columnOrder",
  "columnSizing",
  "columnPinning",
];

/** A whole column layout. */
export type GridColumnLayout = Pick<GridState, GridColumnLayoutKey>;

/** A named layout a person can apply; the slices it leaves out keep their current value. */
export interface GridLayoutPreset {
  /** Unique among the grid's presets. */
  readonly id: string;
  /** Its name in the Layout menu and the announcement. */
  readonly label: string;
  readonly layout: Partial<GridColumnLayout>;
}

/** The layout slices of a state. */
export function columnLayoutOf(state: GridState): GridColumnLayout {
  return {
    columnVisibility: state.columnVisibility,
    columnOrder: state.columnOrder,
    columnSizing: state.columnSizing,
    columnPinning: state.columnPinning,
  };
}

/** A record's entries sorted by key, so two records with the same entries compare equal. */
function sortedEntries(record: Readonly<Record<string, boolean | number>>): string {
  return JSON.stringify(Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b)));
}

/** One layout slice in a form that compares by value. */
function keyOf(layout: Partial<GridColumnLayout>, key: GridColumnLayoutKey): string | undefined {
  switch (key) {
    case "columnVisibility":
      return layout.columnVisibility === undefined ? undefined : sortedEntries(layout.columnVisibility);
    case "columnSizing":
      return layout.columnSizing === undefined ? undefined : sortedEntries(layout.columnSizing);
    case "columnOrder":
      return layout.columnOrder === undefined ? undefined : JSON.stringify(layout.columnOrder);
    case "columnPinning":
      return layout.columnPinning === undefined
        ? undefined
        : JSON.stringify([layout.columnPinning.start, layout.columnPinning.end]);
  }
}

/** Whether the current layout already has every slice the partial layout names. */
export function hasLayout(current: GridColumnLayout, layout: Partial<GridColumnLayout>): boolean {
  return GRID_COLUMN_LAYOUT_KEYS.every((key: GridColumnLayoutKey): boolean => {
    const wanted = keyOf(layout, key);
    return wanted === undefined || wanted === keyOf(current, key);
  });
}
