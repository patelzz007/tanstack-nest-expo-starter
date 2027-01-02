// The preferences use cases: the one query that loads a grid's preferences, and the commands that save and reset
// them. They depend only on the GridPreferencesStore and GridWarnings ports. A store that fails never fails the grid: the
// query gives the defaults and a command reports a failure value, each with a warning.

import type { GridWarnings } from "../ports/grid-ports";
import type { GridPreferencesStore } from "../ports/grid-ports";
import { parseStoredGridPreferences, serializeGridPreferences } from "./preferences-codec";
import { GridPreferencesSchema, type GridPreferences, type GridPreferencesScope } from "./preferences-document";
import { reconcileGridPreferences } from "./preferences-reconcile";
import { storeFailedWarning } from "./preferences-warnings";

/** The ports the use cases need. */
export interface GridPreferencesDependencies {
  readonly store: GridPreferencesStore;
  readonly warnings: GridWarnings;
}

/**
 * The store key of a grid's preferences: the grid id alone for the one local person, so an entry today's DataTable
 * saved under that key is read and migrated; the grid and the user once there are users (#41).
 */
export function gridPreferencesKey(scope: GridPreferencesScope): string {
  const userId = scope.userId ?? null;
  return userId === null ? scope.gridId : `${scope.gridId}#user=${userId}`;
}

/** The error a thrown value carries, as a store adapter's rejection may be anything. */
function errorOf<TThrown>(thrown: TThrown): Error | string {
  return thrown instanceof Error ? thrown : String(thrown);
}

/**
 * Loads a grid's saved preferences, migrated and reconciled with `columnIds` (the current columns, in their defined
 * order). `null` when nothing usable is saved; every problem on the way is reported through the warnings port.
 * Rejects only for duplicate `columnIds` (Phase 0 answer 7).
 */
export async function loadGridPreferences(
  dependencies: GridPreferencesDependencies,
  scope: GridPreferencesScope,
  columnIds: readonly string[],
): Promise<GridPreferences | null> {
  const context = { gridId: scope.gridId, userId: scope.userId ?? null };
  let text: string | null;
  try {
    text = await dependencies.store.get(gridPreferencesKey(scope));
  } catch (error) {
    dependencies.warnings.warn(storeFailedWarning(scope.gridId, "read", errorOf(error)));
    return null;
  }
  if (text === null) {
    return null;
  }
  const stored = parseStoredGridPreferences(text, context);
  for (const warning of stored.warnings) {
    dependencies.warnings.warn(warning);
  }
  if (stored.preferences === null) {
    return null;
  }
  const reconciled = reconcileGridPreferences(stored.preferences, columnIds);
  for (const warning of reconciled.warnings) {
    dependencies.warnings.warn(warning);
  }
  return reconciled.preferences;
}

/** Save a grid's preferences, replacing what was saved. */
export interface SaveGridPreferencesCommand {
  readonly type: "save-grid-preferences";
  readonly preferences: GridPreferences;
}

/** Forget a grid's saved preferences, so it starts from its defaults again. */
export interface ResetGridPreferencesCommand {
  readonly type: "reset-grid-preferences";
  readonly scope: GridPreferencesScope;
}

/** A command on a grid's preferences. */
export type GridPreferencesCommand = SaveGridPreferencesCommand | ResetGridPreferencesCommand;

/** What a preferences command did: done, or why not. It never returns the preferences themselves. */
export type GridPreferencesCommandResult =
  | { readonly ok: true }
  /** `invalid`: the document breaks its own schema, so it was not saved. `store-failed`: the store refused. */
  | { readonly ok: false; readonly error: "invalid" | "store-failed" };

/** Handles one preferences command through the store. Never rejects. */
export async function handleGridPreferencesCommand(
  dependencies: GridPreferencesDependencies,
  command: GridPreferencesCommand,
): Promise<GridPreferencesCommandResult> {
  if (command.type === "reset-grid-preferences") {
    try {
      await dependencies.store.remove(gridPreferencesKey(command.scope));
      return { ok: true };
    } catch (error) {
      dependencies.warnings.warn(storeFailedWarning(command.scope.gridId, "remove", errorOf(error)));
      return { ok: false, error: "store-failed" };
    }
  }
  const parsed = GridPreferencesSchema.safeParse(command.preferences);
  if (!parsed.success) {
    return { ok: false, error: "invalid" };
  }
  try {
    await dependencies.store.set(gridPreferencesKey(parsed.data), serializeGridPreferences(parsed.data));
    return { ok: true };
  } catch (error) {
    dependencies.warnings.warn(storeFailedWarning(parsed.data.gridId, "write", errorOf(error)));
    return { ok: false, error: "store-failed" };
  }
}
