// The pivot configuration in the grid preferences (spec §5.5): the preferences keep the pivot module's own blob,
// `{ version, config }`, opaque to them; this module writes the current version and reads any it knows, through the
// domain's migration, so a saved pivot keeps working after an upgrade and a newer one is refused, not misread.

import {
  gridWarning,
  type GridWarnings,
  migratePivotConfig,
  PIVOT_CONFIG_VERSION,
  type PivotConfig,
  PreferencesJsonSchema,
  type SavedPivot,
  serializePivotConfig,
} from "@repo/ui-kit-logic";
import type { GridPreferencesState } from "@repo/ui/internal/data-grid/features/preferences/use-grid-preferences";
import * as React from "react";

/** The pivot blob to save for `config`. */
export function savedPivotOf(config: PivotConfig): SavedPivot {
  return { version: PIVOT_CONFIG_VERSION, config: PreferencesJsonSchema.parse(JSON.parse(serializePivotConfig(config))) };
}

/** The saved pivot as the current version, or `null` when there is none or it cannot be read (with a warning). */
export function pivotOfSaved(saved: SavedPivot | null, warnings: GridWarnings): PivotConfig | null {
  if (saved === null) {
    return null;
  }
  const read = migratePivotConfig(saved.config);
  if (!read.ok) {
    warnings.warn(
      gridWarning(
        "invalid-option",
        "pivoting",
        `The saved pivot cannot be read (${read.error.issues.join("; ")}); it is not used.`,
      ),
    );
    return null;
  }
  return read.config;
}

/** The pivot kept in the grid preferences, and the way to save a change. */
export interface PersistedPivot {
  /** The saved pivot, for `analyticsState.pivot`; undefined until one is saved, so the table's own applies. */
  readonly pivot: PivotConfig | undefined;
  readonly savePivot: (config: PivotConfig) => void;
}

/** Binds a DataTable's pivot to the grid preferences: read once per saved blob, written on every change. */
export function usePersistedPivot(preferences: GridPreferencesState, warnings: GridWarnings): PersistedPivot {
  const saved = preferences.preferences.pivot;
  const pivot = React.useMemo(() => pivotOfSaved(saved, warnings) ?? undefined, [saved, warnings]);
  const { update } = preferences;
  const savePivot = React.useCallback(
    (config: PivotConfig): void => update((current) => ({ ...current, pivot: savedPivotOf(config) })),
    [update],
  );
  return { pivot, savePivot };
}
