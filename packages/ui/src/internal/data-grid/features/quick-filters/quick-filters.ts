// Quick filters and presets (#51, FIL-014, FIL-020) as the toolbar uses them: whether each is on, whether a quick
// filter that is off still fits in the filter, and the filter and search after a click. The rules are the query
// domain's (`applyGridFilterCommand`): a quick filter adds to or takes from the AND at the root of the filter, so it
// combines with whatever else is filtered; a preset replaces the filter and the search. Clicking the preset already
// shown clears both, so every pressed button can be un-pressed.

import type { GridFilterGroup } from "@repo/contracts";
import {
  applyGridFilterCommand,
  emptyGridQuery,
  type GridFilterCommand,
  type GridFilterPreset,
  type GridQuickFilter,
  type GridWarnings,
  isGridPresetOn,
  isGridQuickFilterOn,
} from "@repo/ui-kit-logic";

/** The filter and search a toolbar control reads and writes. */
export interface FilterAndSearch {
  readonly filter: GridFilterGroup | null;
  readonly search: string;
}

/** A quick filter as the toolbar shows it. */
export interface QuickFilterState {
  readonly quickFilter: GridQuickFilter;
  readonly on: boolean;
  /** `false` when it is off and turning it on would overfill the filter's root. */
  readonly fits: boolean;
}

/** Nothing is reported: a quick filter that does not fit is shown as such before it is clicked. */
const SILENT: GridWarnings = { warn: (): void => undefined };

/** The filter and search after `command`. */
function after(current: FilterAndSearch, command: GridFilterCommand): FilterAndSearch {
  const next = applyGridFilterCommand({ ...emptyGridQuery(1), ...current }, command, SILENT);
  return { filter: next.filter, search: next.search };
}

/** Each quick filter, on or off, and whether it fits. */
export function quickFilterStates(quickFilters: readonly GridQuickFilter[], current: FilterAndSearch): QuickFilterState[] {
  return quickFilters.map((quickFilter: GridQuickFilter): QuickFilterState => {
    const on = isGridQuickFilterOn(current.filter, quickFilter);
    const fits = on || isGridQuickFilterOn(after(current, { type: "toggle-quick-filter", quickFilter }).filter, quickFilter);
    return { quickFilter, on, fits };
  });
}

/** The filter and search with a quick filter turned on or off. */
export function toggleQuickFilter(current: FilterAndSearch, quickFilter: GridQuickFilter): FilterAndSearch {
  return after(current, { type: "toggle-quick-filter", quickFilter });
}

/** Whether a preset is what the grid shows. */
export function isPresetOn(current: FilterAndSearch, preset: GridFilterPreset): boolean {
  return isGridPresetOn(current, preset);
}

/** The filter and search after clicking a preset: the preset, or nothing when it was already shown. */
export function clickPreset(current: FilterAndSearch, preset: GridFilterPreset): FilterAndSearch {
  return after(current, isPresetOn(current, preset) ? { type: "clear-filters" } : { type: "apply-preset", preset });
}
