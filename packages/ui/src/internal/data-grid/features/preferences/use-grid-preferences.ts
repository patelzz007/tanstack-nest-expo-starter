"use client";

// A grid's saved preferences in React, loaded without a hydration mismatch (spec §9; audit finding D3).
//
// The rule: the server render and the first client render use the same preferences, which are the consumer's
// `initialPreferences` (read from a cookie on the server, say) or the grid's defaults. The store is read only after
// mount, and what it holds is applied in one update. Today's DataTable reads `localStorage` in its first render
// instead, so its server HTML and its first client render differ whenever something is saved.

import {
  consoleGridWarnings,
  createDefaultGridPreferences,
  handleGridPreferencesCommand,
  loadGridPreferences,
  reconcileGridPreferences,
  type GridPreferences,
  type GridPreferencesScope,
  type GridWarnings,
  type GridPreferencesStore,
} from "@repo/ui-kit-logic";
import * as React from "react";
import { z } from "zod";

/** What the hook needs: whose preferences, the current columns, and where they are kept. */
export interface UseGridPreferencesOptions {
  readonly scope: GridPreferencesScope;
  /** The grid's current column ids, in their defined order. Duplicates throw (Phase 0 answer 7). */
  readonly columnIds: readonly string[];
  /** Where the preferences are kept. Read after mount, and again only when the grid or the user changes. */
  readonly store: GridPreferencesStore;
  /**
   * What the server and the first client render use, such as preferences the server read from a cookie with
   * `parseStoredGridPreferences`. Defaults to the grid's defaults.
   */
  readonly initialPreferences?: GridPreferences | null;
  /** Where warnings go. The console by default. */
  readonly warnings?: GridWarnings;
}

/** Whether the stored preferences have been applied yet. */
export type GridPreferencesStatus = "initial" | "loaded";

/** A grid's preferences, and how to change them. */
export interface GridPreferencesState {
  /** The preferences, reconciled with the current columns. */
  readonly preferences: GridPreferences;
  /** `initial` until the store has been read: the server render and the hydrating render both say `initial`. */
  readonly status: GridPreferencesStatus;
  /** Changes the preferences and saves them. A failed save warns; the change stays on screen. */
  readonly update: (change: (current: GridPreferences) => GridPreferences) => void;
  /** Goes back to the grid's defaults and forgets what was saved. */
  readonly reset: () => void;
}

const CONSOLE_WARNINGS = consoleGridWarnings;

const ColumnIdsSchema = z.array(z.string());

/** The column ids back from the key the hook compares them by. */
function columnIdsFromKey(key: string): string[] {
  return ColumnIdsSchema.parse(JSON.parse(key));
}

/** What the hook keeps: the preferences, whether the store was read, and whether the person changed anything. */
interface PreferencesSlot {
  readonly preferences: GridPreferences;
  readonly status: GridPreferencesStatus;
  /** Set once the person changes something, so a load that resolves later never overwrites the change. */
  readonly changed: boolean;
}

/** A grid's preferences: the defaults or the initial ones first, then what the store holds, applied after mount. */
export function useGridPreferences(options: UseGridPreferencesOptions): GridPreferencesState {
  const { scope, columnIds, initialPreferences = null } = options;
  const gridId = scope.gridId;
  const userId = scope.userId ?? null;
  const [slot, setSlot] = React.useState<PreferencesSlot>(() => ({
    preferences: initialPreferences ?? createDefaultGridPreferences({ gridId, userId }),
    status: "initial",
    changed: false,
  }));

  // The latest store, warnings and slot, read by the effect and the callbacks without making them re-run. The slot is
  // kept here as well as in state so a change computes from the newest preferences and saves outside a state updater,
  // which React may call twice.
  const latest = React.useRef({ store: options.store, warnings: options.warnings ?? CONSOLE_WARNINGS, columnIds, slot });
  React.useEffect(() => {
    latest.current = { ...latest.current, store: options.store, warnings: options.warnings ?? CONSOLE_WARNINGS, columnIds };
  });

  /** Keeps the next slot in state and in the ref together. */
  const commit = React.useCallback((next: PreferencesSlot): void => {
    latest.current = { ...latest.current, slot: next };
    setSlot(next);
  }, []);

  React.useEffect(() => {
    let active = true;
    const { store, warnings, columnIds: current } = latest.current;
    void loadGridPreferences({ store, warnings }, { gridId, userId }, current).then((loaded): void => {
      if (!active) {
        return;
      }
      const previous = latest.current.slot;
      commit(
        previous.changed || loaded === null
          ? { ...previous, status: "loaded" }
          : { preferences: loaded, status: "loaded", changed: false },
      );
    });
    return (): void => {
      active = false;
    };
  }, [gridId, userId, commit]);

  const update = React.useCallback(
    (change: (current: GridPreferences) => GridPreferences): void => {
      const { store, warnings, slot: previous } = latest.current;
      const preferences = change(previous.preferences);
      commit({ preferences, status: previous.status, changed: true });
      void handleGridPreferencesCommand({ store, warnings }, { type: "save-grid-preferences", preferences });
    },
    [commit],
  );

  const reset = React.useCallback((): void => {
    const { store, warnings, slot: previous } = latest.current;
    commit({ preferences: createDefaultGridPreferences({ gridId, userId }), status: previous.status, changed: true });
    void handleGridPreferencesCommand({ store, warnings }, { type: "reset-grid-preferences", scope: { gridId, userId } });
  }, [gridId, userId, commit]);

  // Reconciled on every change of the preferences or of the column ids (compared by value, so an inline array of the
  // same ids keeps the same result).
  const columnsKey = JSON.stringify(columnIds);
  const preferences = React.useMemo(
    () => reconcileGridPreferences(slot.preferences, columnIdsFromKey(columnsKey)).preferences,
    [slot.preferences, columnsKey],
  );

  return { preferences, status: slot.status, update, reset };
}
