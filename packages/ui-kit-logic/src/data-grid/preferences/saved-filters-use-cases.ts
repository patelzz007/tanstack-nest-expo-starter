// The saved-filters use cases (FIL-016): a query that lists one person's saved filters on a grid, and one handler that
// runs a command on them, through the GridPreferencesStore port. They follow the saved views exactly: each command
// loads the collection, applies the pure command handler and saves the result; commands and queries on one service run
// one after another; stored filters that cannot be read are discarded with a warning, and filters written by a newer
// grid, or a store that cannot be read, are never overwritten.

import { z } from "zod";

import type { GridWarning } from "../types/grid-warning";
import { gridWarning } from "../types/grid-warning";
import { parseStoredJson } from "./preferences-codec";
import type { GridPreferencesScope } from "./preferences-document";
import { gridPreferencesKey } from "./preferences-use-cases";
import { PREFERENCES_WARNING_CODES, storeFailedWarning, type PreferencesDiscardReason } from "./preferences-warnings";
import {
  applySavedFilterCommand,
  createEmptySavedFilterCollection,
  listSavedFilters,
  SAVED_FILTERS_VERSION,
  SavedFilterCollectionSchema,
  type SavedFilterCollection,
  type SavedFilterCommand,
  type SavedFilterEntry,
  type SavedFilterError,
} from "./saved-filters";
import type { SavedViewsDependencies } from "./saved-views-use-cases";

/** The ports the saved-filters use cases need: the same as the saved views'. */
export type SavedFiltersDependencies = SavedViewsDependencies;

/** The store key of a person's saved filters on a grid, beside the key of their preferences. */
export function savedFiltersKey(scope: GridPreferencesScope): string {
  return `${gridPreferencesKey(scope)}#saved-filters`;
}

/** What a saved-filter command did: the filter it touched, or why it was refused. Never the collection itself. */
export type SavedFilterCommandResult =
  | { readonly ok: true; readonly filterId: string }
  /** A domain refusal (with the matching filter for `already-saved`), `store-failed`, or `unsupported-version`. */
  | {
      readonly ok: false;
      readonly error: SavedFilterError | "store-failed" | "unsupported-version";
      readonly existingId?: string;
    };

/** One person's saved filters on one grid. */
export interface SavedFiltersService {
  /** The saved filters, oldest first. */
  list(): Promise<readonly SavedFilterEntry[]>;
  /** Runs one command. Never rejects. */
  execute(command: SavedFilterCommand): Promise<SavedFilterCommandResult>;
}

/** Stored saved filters that could not be read, so the grid starts with none. */
export function savedFiltersDiscardedWarning(gridId: string, reason: PreferencesDiscardReason): GridWarning {
  return gridWarning(
    PREFERENCES_WARNING_CODES.discarded,
    gridId,
    `Saved filters of grid "${gridId}" were discarded (${reason}). The grid starts with no saved filters.`,
  );
}

/** The collection as loaded, and whether a command may overwrite it. */
type LoadedSavedFilters =
  | { readonly writable: true; readonly collection: SavedFilterCollection }
  | {
      readonly writable: false;
      readonly collection: SavedFilterCollection;
      readonly error: "store-failed" | "unsupported-version";
    };

/** Any object, with its `version` if it has one. */
const VersionProbeSchema = z.looseObject({ version: z.number().int().nonnegative().optional() });

/** The error a thrown value carries, as a store adapter's rejection may be anything. */
function errorOf<TThrown>(thrown: TThrown): Error | string {
  return thrown instanceof Error ? thrown : String(thrown);
}

/** Nothing: what the queue waits for is only that an operation has settled. */
function settled(): void {
  return undefined;
}

/** Runs one operation after another, so a command never interleaves with another on the same filters. */
function createQueue(): <TResult>(operation: () => Promise<TResult>) => Promise<TResult> {
  let tail: Promise<void> = Promise.resolve();
  return <TResult>(operation: () => Promise<TResult>): Promise<TResult> => {
    const run = tail.then(operation);
    tail = run.then(settled, settled);
    return run;
  };
}

/** Creates the saved-filters service of one person on one grid. */
export function createSavedFiltersService(
  dependencies: SavedFiltersDependencies,
  scope: GridPreferencesScope,
): SavedFiltersService {
  const key = savedFiltersKey(scope);
  const empty = createEmptySavedFilterCollection(scope);
  const enqueue = createQueue();

  /** Reads the stored collection, warning about anything it has to discard. */
  async function load(): Promise<LoadedSavedFilters> {
    let text: string | null;
    try {
      text = await dependencies.store.get(key);
    } catch (error) {
      dependencies.warnings.warn(storeFailedWarning(scope.gridId, "read", errorOf(error)));
      return { writable: false, collection: empty, error: "store-failed" };
    }
    if (text === null) return { writable: true, collection: empty };
    const json = parseStoredJson(text);
    if (!json.ok) {
      dependencies.warnings.warn(savedFiltersDiscardedWarning(scope.gridId, json.reason));
      return { writable: true, collection: empty };
    }
    const probe = VersionProbeSchema.safeParse(json.value);
    if (probe.success && (probe.data.version ?? 0) > SAVED_FILTERS_VERSION) {
      dependencies.warnings.warn(savedFiltersDiscardedWarning(scope.gridId, "newer-version"));
      return { writable: false, collection: empty, error: "unsupported-version" };
    }
    const parsed = SavedFilterCollectionSchema.safeParse(json.value);
    if (!parsed.success) {
      dependencies.warnings.warn(savedFiltersDiscardedWarning(scope.gridId, probe.success ? "invalid" : "unrecognised"));
      return { writable: true, collection: empty };
    }
    if (parsed.data.gridId !== scope.gridId) {
      dependencies.warnings.warn(savedFiltersDiscardedWarning(scope.gridId, "other-grid"));
      return { writable: true, collection: empty };
    }
    return { writable: true, collection: parsed.data };
  }

  /** Loads, applies the command and saves. */
  async function execute(command: SavedFilterCommand): Promise<SavedFilterCommandResult> {
    const loaded = await load();
    if (!loaded.writable) return { ok: false, error: loaded.error };
    const transition = applySavedFilterCommand(loaded.collection, command, {
      now: dependencies.clock.now(),
      newFilterId: dependencies.ids.next(),
    });
    if (!transition.ok) return transition;
    try {
      await dependencies.store.set(key, JSON.stringify(transition.collection));
      return { ok: true, filterId: transition.filterId };
    } catch (error) {
      dependencies.warnings.warn(storeFailedWarning(scope.gridId, "write", errorOf(error)));
      return { ok: false, error: "store-failed" };
    }
  }

  return {
    list: (): Promise<readonly SavedFilterEntry[]> => enqueue(async () => listSavedFilters((await load()).collection)),
    execute: (command: SavedFilterCommand): Promise<SavedFilterCommandResult> => enqueue(() => execute(command)),
  };
}
