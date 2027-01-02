// Reading and writing the preferences as the text a store keeps. Reading never throws: text that is too large, not
// JSON, not ours, from a newer grid or invalid is discarded, and the caller gets the reason as a warning value.

import type { GridWarning } from "../types/grid-warning";
import type { GridPreferences } from "./preferences-document";
import { PreferencesDocumentJsonSchema, type PreferencesJsonValue } from "./preferences-json";
import { migrateGridPreferences, type PreferencesMigrationContext } from "./preferences-migrations";
import { preferencesDiscardedWarning, type PreferencesDiscardReason } from "./preferences-warnings";

/** The longest stored text the grid reads, in UTF-16 code units: far more than any real layout needs. */
export const GRID_PREFERENCES_MAX_STORED_LENGTH = 512 * 1024;

/** What reading stored text gave: bounded JSON, or why there is none. */
export type StoredJsonResult =
  | { readonly ok: true; readonly value: PreferencesJsonValue }
  | { readonly ok: false; readonly reason: PreferencesDiscardReason };

/**
 * Stored text as bounded JSON (spec §10): refused before parsing when it is too large, and refused when it is not
 * JSON or nests deeper than a document may. Shared by the preferences, the saved views and the saved filters.
 */
export function parseStoredJson(text: string): StoredJsonResult {
  if (text.length > GRID_PREFERENCES_MAX_STORED_LENGTH) {
    return { ok: false, reason: "too-large" };
  }
  try {
    const parsed = PreferencesDocumentJsonSchema.safeParse(JSON.parse(text));
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, reason: "unrecognised" };
  } catch {
    return { ok: false, reason: "corrupted-json" };
  }
}

/** What reading stored preferences gave: the current document, or `null` and the warning that says why. */
export interface StoredPreferencesResult {
  readonly preferences: GridPreferences | null;
  /** The version the text was written in, when it was migrated from an older one. */
  readonly migratedFrom: number | null;
  readonly warnings: readonly GridWarning[];
}

/** Stored text as the current preferences document, migrated if it is older. Never throws. */
export function parseStoredGridPreferences(text: string, context: PreferencesMigrationContext): StoredPreferencesResult {
  const json = parseStoredJson(text);
  if (!json.ok) {
    return { preferences: null, migratedFrom: null, warnings: [preferencesDiscardedWarning(context.gridId, json.reason)] };
  }
  const migrated = migrateGridPreferences(json.value, context);
  if (!migrated.ok) {
    return { preferences: null, migratedFrom: null, warnings: [preferencesDiscardedWarning(context.gridId, migrated.failure)] };
  }
  return { preferences: migrated.preferences, migratedFrom: migrated.migratedFrom, warnings: [] };
}

/** The document as the text a store keeps. */
export function serializeGridPreferences(preferences: GridPreferences): string {
  return JSON.stringify(preferences);
}
