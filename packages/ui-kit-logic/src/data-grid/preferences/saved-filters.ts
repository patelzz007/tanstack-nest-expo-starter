// Saved filters (#51, FIL-016): named filters one person keeps on one grid and applies again in one step ("Overdue in
// APAC"). Each is the named-filter value object (`GridNamedFilter`: a name, a filter tree and a search) with an id and
// its times. Personal only for now, like saved views (answer 36); they connect to real users after #41.
//
// The collection of one person's saved filters on one grid is the aggregate: its schema holds the invariants (ids and
// names are unique, each filter is valid for the wire contract), and every change goes through one pure command
// handler, which returns the next collection or an error value. The use cases in `saved-filters-use-cases.ts` load and
// save it through the store.

import { z } from "zod";

import {
  createGridNamedFilter,
  GRID_NAMED_FILTER_MAX_NAME,
  type GridNamedFilter,
  GridNamedFilterSchema,
  isSameGridNamedFilter,
} from "../filtering/grid-named-filter";
import { GridPreferencesIdSchema, type GridPreferencesScope } from "./preferences-document";

/** The version of the saved-filters document this code writes. */
export const SAVED_FILTERS_VERSION = 1;
/** The most filters one person keeps on one grid. */
export const SAVED_FILTERS_MAX_FILTERS = 100;

/** A filter's name as it is compared: trimmed and case-folded, so "Mine" and " mine " are the same name. */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/** Whether no string in a list appears twice. */
function hasNoDuplicates(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

/** One saved filter: the named filter, its id and its times (epoch milliseconds). */
export const SavedFilterEntrySchema = GridNamedFilterSchema.extend({
  id: GridPreferencesIdSchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

/** One saved filter. */
export type SavedFilterEntry = z.output<typeof SavedFilterEntrySchema>;

/** One person's saved filters on one grid: the aggregate. */
export const SavedFilterCollectionSchema = z
  .object({
    version: z.literal(SAVED_FILTERS_VERSION),
    gridId: GridPreferencesIdSchema,
    userId: GridPreferencesIdSchema.nullable(),
    /** The filters, oldest first. */
    filters: z.array(SavedFilterEntrySchema).max(SAVED_FILTERS_MAX_FILTERS),
  })
  .refine((collection) => hasNoDuplicates(collection.filters.map((entry) => entry.id)), {
    message: "Two saved filters share an id",
  })
  .refine((collection) => hasNoDuplicates(collection.filters.map((entry) => nameKey(entry.name))), {
    message: "Two saved filters share a name",
  });

/** One person's saved filters on one grid. */
export type SavedFilterCollection = z.output<typeof SavedFilterCollectionSchema>;

/** A collection with no saved filters. */
export function createEmptySavedFilterCollection(scope: GridPreferencesScope): SavedFilterCollection {
  return { version: SAVED_FILTERS_VERSION, gridId: scope.gridId, userId: scope.userId ?? null, filters: [] };
}

/** Keep what the grid matches now under a name. */
export interface SaveSavedFilterCommand {
  readonly type: "save-saved-filter";
  readonly name: string;
  readonly filter: GridNamedFilter["filter"];
  readonly search: string;
}

/** Give a saved filter another name. */
export interface RenameSavedFilterCommand {
  readonly type: "rename-saved-filter";
  readonly filterId: string;
  readonly name: string;
}

/** Forget a saved filter. */
export interface DeleteSavedFilterCommand {
  readonly type: "delete-saved-filter";
  readonly filterId: string;
}

/** A command on one person's saved filters. */
export type SavedFilterCommand = SaveSavedFilterCommand | RenameSavedFilterCommand | DeleteSavedFilterCommand;

/** Why a saved-filter command was refused. */
export type SavedFilterError =
  /** The name is blank. */
  | "name-empty"
  /** The name is longer than {@link GRID_NAMED_FILTER_MAX_NAME}. */
  | "name-too-long"
  /** Another saved filter already has this name (compared trimmed and case-folded). */
  | "name-taken"
  /** A saved filter already matches the same rows; it is not saved twice. */
  | "already-saved"
  /** No saved filter has this id. */
  | "not-found"
  /** The person already keeps {@link SAVED_FILTERS_MAX_FILTERS} filters. */
  | "limit-reached"
  /** The filter or the search breaks the wire contract (too deep, too long). */
  | "invalid-filter";

/** What the handler needs besides the command: the time, and the id a new filter gets. It stays pure. */
export interface SavedFilterCommandContext {
  readonly now: number;
  readonly newFilterId: string;
}

/** The next collection and the filter the command touched, or why the command was refused. */
export type SavedFilterTransition =
  | { readonly ok: true; readonly collection: SavedFilterCollection; readonly filterId: string }
  | { readonly ok: false; readonly error: SavedFilterError; readonly existingId?: string };

/** Why a name cannot be used for the filter `exceptId` (or a new filter), or `null` when it can. */
function nameProblem(collection: SavedFilterCollection, name: string, exceptId: string | null): SavedFilterError | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "name-empty";
  if (trimmed.length > GRID_NAMED_FILTER_MAX_NAME) return "name-too-long";
  const key = nameKey(name);
  return collection.filters.some((entry) => entry.id !== exceptId && nameKey(entry.name) === key) ? "name-taken" : null;
}

/** The collection with one more filter, unless it is full, already holds the same filter, or a part is refused. */
function saveFilter(
  collection: SavedFilterCollection,
  command: SaveSavedFilterCommand,
  context: SavedFilterCommandContext,
): SavedFilterTransition {
  const problem = nameProblem(collection, command.name, null);
  if (problem !== null) return { ok: false, error: problem };
  const named = createGridNamedFilter({ name: command.name, filter: command.filter, search: command.search });
  if (!named.ok) return { ok: false, error: "invalid-filter" };
  const same = collection.filters.find((entry) => isSameGridNamedFilter(entry, named.value));
  if (same !== undefined) return { ok: false, error: "already-saved", existingId: same.id };
  if (collection.filters.length >= SAVED_FILTERS_MAX_FILTERS) return { ok: false, error: "limit-reached" };
  const entry: SavedFilterEntry = { ...named.value, id: context.newFilterId, createdAt: context.now, updatedAt: context.now };
  return { ok: true, collection: { ...collection, filters: [...collection.filters, entry] }, filterId: entry.id };
}

/**
 * Applies one command to a collection. Pure: the same collection, command and context give the same result. A refused
 * command returns an error value and leaves the collection as it was; `already-saved` names the filter that matches.
 */
export function applySavedFilterCommand(
  collection: SavedFilterCollection,
  command: SavedFilterCommand,
  context: SavedFilterCommandContext,
): SavedFilterTransition {
  switch (command.type) {
    case "save-saved-filter":
      return saveFilter(collection, command, context);
    case "rename-saved-filter": {
      if (findSavedFilter(collection, command.filterId) === null) return { ok: false, error: "not-found" };
      const problem = nameProblem(collection, command.name, command.filterId);
      if (problem !== null) return { ok: false, error: problem };
      const filters = collection.filters.map((entry) =>
        entry.id === command.filterId ? { ...entry, name: command.name.trim(), updatedAt: context.now } : entry,
      );
      return { ok: true, collection: { ...collection, filters }, filterId: command.filterId };
    }
    case "delete-saved-filter": {
      if (findSavedFilter(collection, command.filterId) === null) return { ok: false, error: "not-found" };
      const filters = collection.filters.filter((entry) => entry.id !== command.filterId);
      return { ok: true, collection: { ...collection, filters }, filterId: command.filterId };
    }
  }
}

/** The saved filter with this id, or `null`. */
export function findSavedFilter(collection: SavedFilterCollection, filterId: string): SavedFilterEntry | null {
  return collection.filters.find((entry) => entry.id === filterId) ?? null;
}

/** The saved filters, oldest first: the read model of a saved-filter menu. */
export function listSavedFilters(collection: SavedFilterCollection): readonly SavedFilterEntry[] {
  return collection.filters;
}
