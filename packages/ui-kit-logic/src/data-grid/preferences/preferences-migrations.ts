// Preferences migrations (spec §9): a chain of pure functions, each taking a document of one version to the next.
// A document is read at whatever version it was written in and walked up the chain to the current one; one that no
// step can take further is discarded by the caller with a warning, never a crash.
//
// Each step validates its own input against a frozen schema of that version, so a later change to the current schema
// never changes what an old step accepts.

import { z } from "zod";

import {
  GRID_PREFERENCES_VERSION,
  GridPreferencesSchema,
  type GridDensity,
  type GridPreferences,
  type SavedSort,
} from "./preferences-document";
import type { PreferencesJsonValue } from "./preferences-json";

/** What a migration step knows besides the document: the grid being read, which the oldest shape did not store. */
export interface PreferencesMigrationContext {
  readonly gridId: string;
  readonly userId: string | null;
}

/** One step of the chain: from one version to the next. `null` when the input is not a valid document of `from`. */
export interface PreferencesMigration {
  readonly from: number;
  readonly to: number;
  migrate(input: PreferencesJsonValue, context: PreferencesMigrationContext): PreferencesJsonValue | null;
}

/**
 * Version 0: what DataTable saved before #51, under `datatable:v2:<namespace>:<key>`, with no version field. Frozen
 * here as it was written by `table/prefs.ts`, so the legacy table's own schema can change or be deleted (Phase 13).
 * Strict: an object with keys that table never wrote is not one of its documents.
 */
const LegacyPreferencesSchema = z
  .object({
    columnVisibility: z.record(z.string(), z.boolean()).optional(),
    pageSize: z.number().int().positive().optional(),
    sorting: z.array(z.object({ id: z.string(), desc: z.boolean() })).optional(),
    columnPinning: z.object({ start: z.array(z.string()).optional(), end: z.array(z.string()).optional() }).optional(),
    columnOrder: z.array(z.string()).optional(),
    columnSizing: z.record(z.string(), z.number().positive()).optional(),
    density: z.enum(["compact", "comfortable", "spacious"]).optional(),
  })
  .strict();

/** A version-0 document. */
type LegacyPreferences = z.output<typeof LegacyPreferencesSchema>;

/** The ids of a list, each once, in the order they first appear. */
function distinct(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/** The legacy density in today's names: `comfortable` is `default` now (Phase 0 answer 10). */
function migrateLegacyDensity(density: LegacyPreferences["density"]): GridDensity | null {
  if (density === undefined) {
    return null;
  }
  return density === "comfortable" ? "default" : density;
}

/** The legacy TanStack sort (`{ id, desc }`) as saved sorts with an explicit direction, each column once. */
function migrateLegacySorting(sorting: LegacyPreferences["sorting"] = []): SavedSort[] {
  const seen = new Set<string>();
  const sorts: SavedSort[] = [];
  for (const entry of sorting) {
    if (!seen.has(entry.id)) {
      seen.add(entry.id);
      sorts.push({ columnId: entry.id, direction: entry.desc ? "desc" : "asc", nulls: null });
    }
  }
  return sorts;
}

/** Version 0 to 1: the legacy DataTable shape as the first versioned document. */
function migrateLegacyToV1(input: PreferencesJsonValue, context: PreferencesMigrationContext): PreferencesJsonValue | null {
  const parsed = LegacyPreferencesSchema.safeParse(input);
  if (!parsed.success) {
    return null;
  }
  const legacy = parsed.data;
  const start = distinct(legacy.columnPinning?.start ?? []);
  const pinnedToStart = new Set(start);
  const migrated: GridPreferences = {
    version: 1,
    gridId: context.gridId,
    userId: context.userId,
    viewId: null,
    columns: {
      order: distinct(legacy.columnOrder ?? []),
      widths: legacy.columnSizing ?? {},
      visibility: legacy.columnVisibility ?? {},
      // A column the old table pinned to both sides stays at the start, where it would have shown first.
      pinning: { start, end: distinct(legacy.columnPinning?.end ?? []).filter((id) => !pinnedToStart.has(id)) },
    },
    density: migrateLegacyDensity(legacy.density),
    pageSize: legacy.pageSize ?? null,
    sorting: migrateLegacySorting(legacy.sorting),
    filters: [],
    globalSearch: "",
    grouping: [],
    pivot: null,
  };
  return migrated;
}

/** The chain, oldest step first. Add a step here, and bump `GRID_PREFERENCES_VERSION`, when the document changes. */
export const GRID_PREFERENCES_MIGRATIONS: readonly PreferencesMigration[] = [{ from: 0, to: 1, migrate: migrateLegacyToV1 }];

/** Why a stored document could not be read as the current version. */
export type PreferencesMigrationFailure =
  /** Not an object, or a `version` that is not a whole number. */
  | "unrecognised"
  /** Written by a newer version of the grid than this one. */
  | "newer-version"
  /** A known version, but not a valid document of it. */
  | "invalid"
  /** A valid document of another grid. */
  | "other-grid";

/** A document brought to the current version, or why it could not be. */
export type PreferencesMigrationResult =
  | {
      readonly ok: true;
      readonly preferences: GridPreferences;
      /** The version the document was written in, when it was older than the current one. */
      readonly migratedFrom: number | null;
    }
  | {
      readonly ok: false;
      readonly failure: PreferencesMigrationFailure;
      /** The version the value was written in, or `null` when it is not a preferences document at all. */
      readonly version: number | null;
    };

/** Any object, with its `version` if it has one. */
const VersionProbeSchema = z.looseObject({ version: z.number().int().nonnegative().optional() });

/** The version a stored value was written in (0 for the unversioned legacy shape), or `null` when it is not ours. */
function detectVersion(input: PreferencesJsonValue): number | null {
  const probe = VersionProbeSchema.safeParse(input);
  if (!probe.success) {
    return null;
  }
  return probe.data.version ?? 0;
}

/**
 * Brings a stored value to the current version through the chain. Pure: the same input gives the same result, and
 * a current document comes back unchanged, so migrating twice is the same as migrating once.
 */
export function migrateGridPreferences(
  input: PreferencesJsonValue,
  context: PreferencesMigrationContext,
  migrations: readonly PreferencesMigration[] = GRID_PREFERENCES_MIGRATIONS,
): PreferencesMigrationResult {
  const writtenIn = detectVersion(input);
  if (writtenIn === null) {
    return { ok: false, failure: "unrecognised", version: null };
  }
  if (writtenIn > GRID_PREFERENCES_VERSION) {
    return { ok: false, failure: "newer-version", version: writtenIn };
  }
  let document = input;
  let version = writtenIn;
  for (const step of migrations) {
    if (step.from === version) {
      const next = step.migrate(document, context);
      if (next === null) {
        return { ok: false, failure: "invalid", version: writtenIn };
      }
      document = next;
      version = step.to;
    }
  }
  const current = GridPreferencesSchema.safeParse(document);
  if (!current.success) {
    return { ok: false, failure: "invalid", version: writtenIn };
  }
  if (current.data.gridId !== context.gridId) {
    return { ok: false, failure: "other-grid", version: writtenIn };
  }
  return { ok: true, preferences: current.data, migratedFrom: writtenIn === GRID_PREFERENCES_VERSION ? null : writtenIn };
}
