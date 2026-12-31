"use client";

// Quick filters and presets (#51, FIL-014, FIL-020): a row of buttons that stay pressed while what they filter is
// applied. A quick filter adds itself to the filter and leaves the rest; a preset replaces the filter and the search,
// and clicking the one shown clears it. A quick filter that would overfill the filter stays visible but disabled,
// with the reason under the row.

import type { GridFilterPreset, GridQuickFilter } from "@repo/ui-kit-logic";
import { Toggle } from "@repo/ui/components/toggle";
import {
  clickPreset,
  type FilterAndSearch,
  isPresetOn,
  type QuickFilterState,
  quickFilterStates,
  toggleQuickFilter,
} from "@repo/ui/internal/data-grid/features/quick-filters/quick-filters";
import {
  type QuickFiltersLabels,
  resolveQuickFiltersLabels,
} from "@repo/ui/internal/data-grid/features/quick-filters/quick-filters-labels";
import * as React from "react";

/** The props of `DataTableQuickFilters`. */
export interface DataTableQuickFiltersProps {
  readonly quickFilters?: readonly GridQuickFilter[] | undefined;
  readonly presets?: readonly GridFilterPreset[] | undefined;
  readonly current: FilterAndSearch;
  readonly onChange: (next: FilterAndSearch) => void;
  readonly labels?: Partial<QuickFiltersLabels> | undefined;
}

/** The quick filters and presets; nothing when there are none. */
export function DataTableQuickFilters({
  quickFilters = [],
  presets = [],
  current,
  onChange,
  labels: labelsProp,
}: DataTableQuickFiltersProps): React.JSX.Element | null {
  const labels = resolveQuickFiltersLabels(labelsProp);
  const reasonId = React.useId();
  const states = quickFilterStates(quickFilters, current);
  const blocked = states.some((state: QuickFilterState): boolean => !state.fits);
  if (quickFilters.length === 0 && presets.length === 0) return null;

  return (
    <div data-slot="quick-filters" className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {presets.length === 0 ? null : (
          <div role="group" aria-label={labels.presets} className="flex flex-wrap items-center gap-1">
            {presets.map((preset: GridFilterPreset): React.JSX.Element => (
              <Toggle
                key={preset.id}
                variant="outline"
                size="sm"
                pressed={isPresetOn(current, preset)}
                onPressedChange={(): void => onChange(clickPreset(current, preset))}
              >
                {preset.label}
              </Toggle>
            ))}
          </div>
        )}
        {quickFilters.length === 0 ? null : (
          <div role="group" aria-label={labels.quickFilters} className="flex flex-wrap items-center gap-1">
            {states.map(({ quickFilter, on, fits }: QuickFilterState): React.JSX.Element => (
              <Toggle
                key={quickFilter.id}
                variant="outline"
                size="sm"
                pressed={on}
                disabled={!fits}
                aria-describedby={fits ? undefined : reasonId}
                onPressedChange={(): void => onChange(toggleQuickFilter(current, quickFilter))}
              >
                {quickFilter.label}
              </Toggle>
            ))}
          </div>
        )}
      </div>
      {blocked ? (
        <p id={reasonId} className="text-xs text-muted-foreground">
          {labels.full}
        </p>
      ) : null}
    </div>
  );
}
