// Saved views (answer 36): named snapshots of a grid's query, column layout and grouping that one person keeps and
// switches between. Personal only for now; they connect to real users after #41.
//
// The collection of one person's views on one grid is the aggregate: its schema holds the invariants (ids and names
// are unique, the default view exists), and every change goes through one pure command handler, which returns the
// next collection or an error value. The use cases in `saved-views-use-cases.ts` load and save it through the store.

import { z } from "zod";

import {
  GRID_PREFERENCES_MAX_SEARCH_LENGTH,
  GridColumnLayoutSchema,
  GridDensitySchema,
  GridPreferencesIdSchema,
  SavedFiltersSchema,
  SavedSortingSchema,
  type GridPreferences,
  type GridPreferencesScope,
} from "./preferences-document";

/** The version of the saved-views document this code writes. */
export const SAVED_VIEWS_VERSION = 1;
/** The most views one person keeps on one grid. */
export const SAVED_VIEWS_MAX_VIEWS = 100;
/** The longest view name. */
export const SAVED_VIEW_MAX_NAME_LENGTH = 80;

/** A view's name as it is compared: trimmed and case-folded, so "Mine" and " mine " are the same name. */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/** Whether no string in a list appears twice. */
function hasNoDuplicates(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

/** What a view restores: the query, the column layout and the grouping. */
export const SavedViewSnapshotSchema = z.object({
  query: z.object({
    sorting: SavedSortingSchema,
    filters: SavedFiltersSchema,
    globalSearch: z.string().max(GRID_PREFERENCES_MAX_SEARCH_LENGTH),
  }),
  layout: z.object({ columns: GridColumnLayoutSchema, density: GridDensitySchema.nullable() }),
  grouping: z.array(GridPreferencesIdSchema).refine(hasNoDuplicates),
});

/** What a view restores. */
export type SavedViewSnapshot = z.output<typeof SavedViewSnapshotSchema>;

/** A view's name: not blank, and bounded. Kept trimmed; compared case-folded too. */
export const SavedViewNameSchema = z
  .string()
  .max(SAVED_VIEW_MAX_NAME_LENGTH)
  .refine((name) => name.trim().length > 0);

/** One saved view. Times are epoch milliseconds. */
export const SavedViewSchema = z.object({
  id: GridPreferencesIdSchema,
  name: SavedViewNameSchema,
  snapshot: SavedViewSnapshotSchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

/** One saved view. */
export type SavedView = z.output<typeof SavedViewSchema>;

/** One person's saved views on one grid: the aggregate. */
export const SavedViewCollectionSchema = z
  .object({
    version: z.literal(SAVED_VIEWS_VERSION),
    gridId: GridPreferencesIdSchema,
    userId: GridPreferencesIdSchema.nullable(),
    /** The view the grid opens with, or `null` for the grid's own defaults. */
    defaultViewId: GridPreferencesIdSchema.nullable(),
    /** The views, oldest first. */
    views: z.array(SavedViewSchema).max(SAVED_VIEWS_MAX_VIEWS),
  })
  .refine((collection) => hasNoDuplicates(collection.views.map((view) => view.id)), { message: "Two views share an id" })
  .refine((collection) => hasNoDuplicates(collection.views.map((view) => nameKey(view.name))), {
    message: "Two views share a name",
  })
  .refine(
    (collection) => collection.defaultViewId === null || collection.views.some((view) => view.id === collection.defaultViewId),
    { message: "The default view does not exist" },
  );

/** One person's saved views on one grid. */
export type SavedViewCollection = z.output<typeof SavedViewCollectionSchema>;

/** A collection with no views. */
export function createEmptySavedViewCollection(scope: GridPreferencesScope): SavedViewCollection {
  return { version: SAVED_VIEWS_VERSION, gridId: scope.gridId, userId: scope.userId ?? null, defaultViewId: null, views: [] };
}

/** Save the current state as a new view. */
export interface CreateSavedViewCommand {
  readonly type: "create-saved-view";
  readonly name: string;
  readonly snapshot: SavedViewSnapshot;
}

/** Give a view another name. */
export interface RenameSavedViewCommand {
  readonly type: "rename-saved-view";
  readonly viewId: string;
  readonly name: string;
}

/** Replace what a view restores with the current state. */
export interface UpdateSavedViewCommand {
  readonly type: "update-saved-view";
  readonly viewId: string;
  readonly snapshot: SavedViewSnapshot;
}

/** Copy a view under a new name. The name comes from the caller, which knows the reader's language. */
export interface DuplicateSavedViewCommand {
  readonly type: "duplicate-saved-view";
  readonly viewId: string;
  readonly name: string;
}

/** Forget a view. When it was the default, the grid opens with its own defaults again. */
export interface DeleteSavedViewCommand {
  readonly type: "delete-saved-view";
  readonly viewId: string;
}

/** Choose the view the grid opens with; `null` for the grid's own defaults. */
export interface SetDefaultSavedViewCommand {
  readonly type: "set-default-saved-view";
  readonly viewId: string | null;
}

/** A command on one person's saved views. */
export type SavedViewCommand =
  | CreateSavedViewCommand
  | RenameSavedViewCommand
  | UpdateSavedViewCommand
  | DuplicateSavedViewCommand
  | DeleteSavedViewCommand
  | SetDefaultSavedViewCommand;

/** Why a saved-view command was refused. */
export type SavedViewError =
  /** The name is blank. */
  | "name-empty"
  /** The name is longer than {@link SAVED_VIEW_MAX_NAME_LENGTH}. */
  | "name-too-long"
  /** Another view already has this name (compared trimmed and case-folded). */
  | "name-taken"
  /** No view has this id. */
  | "not-found"
  /** The person already keeps {@link SAVED_VIEWS_MAX_VIEWS} views. */
  | "limit-reached"
  /** The snapshot breaks its schema. */
  | "invalid-snapshot";

/** What the handler needs besides the command: the time, and the id a new view gets. It stays pure. */
export interface SavedViewCommandContext {
  /** Now, in epoch milliseconds. */
  readonly now: number;
  /** The id for a view the command creates, made by the caller's id generator. */
  readonly newViewId: string;
}

/** The next collection and the view the command touched, or why the command was refused. */
export type SavedViewTransition =
  | { readonly ok: true; readonly collection: SavedViewCollection; readonly viewId: string | null }
  | { readonly ok: false; readonly error: SavedViewError };

/** Why a name cannot be used for the view `exceptViewId` (or a new view), or `null` when it can. */
function nameProblem(collection: SavedViewCollection, name: string, exceptViewId: string | null): SavedViewError | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return "name-empty";
  }
  if (trimmed.length > SAVED_VIEW_MAX_NAME_LENGTH) {
    return "name-too-long";
  }
  const key = nameKey(name);
  return collection.views.some((view) => view.id !== exceptViewId && nameKey(view.name) === key) ? "name-taken" : null;
}

/** The collection with one more view, unless it is full or the name or the snapshot is refused. */
function addView(
  collection: SavedViewCollection,
  name: string,
  snapshot: SavedViewSnapshot,
  context: SavedViewCommandContext,
): SavedViewTransition {
  if (collection.views.length >= SAVED_VIEWS_MAX_VIEWS) {
    return { ok: false, error: "limit-reached" };
  }
  const problem = nameProblem(collection, name, null);
  if (problem !== null) {
    return { ok: false, error: problem };
  }
  const parsed = SavedViewSnapshotSchema.safeParse(snapshot);
  if (!parsed.success) {
    return { ok: false, error: "invalid-snapshot" };
  }
  const view: SavedView = {
    id: context.newViewId,
    name: name.trim(),
    snapshot: parsed.data,
    createdAt: context.now,
    updatedAt: context.now,
  };
  return { ok: true, collection: { ...collection, views: [...collection.views, view] }, viewId: view.id };
}

/** The collection with one view changed by `change`, or `not-found`. */
function changeView(
  collection: SavedViewCollection,
  viewId: string,
  change: (view: SavedView) => SavedView,
): SavedViewTransition {
  const view = collection.views.find((candidate) => candidate.id === viewId);
  if (view === undefined) {
    return { ok: false, error: "not-found" };
  }
  const next = change(view);
  return {
    ok: true,
    collection: { ...collection, views: collection.views.map((candidate) => (candidate.id === viewId ? next : candidate)) },
    viewId,
  };
}

/**
 * Applies one command to a collection. Pure: the same collection, command and context give the same result. A
 * refused command returns an error value and leaves the collection as it was.
 */
export function applySavedViewCommand(
  collection: SavedViewCollection,
  command: SavedViewCommand,
  context: SavedViewCommandContext,
): SavedViewTransition {
  switch (command.type) {
    case "create-saved-view":
      return addView(collection, command.name, command.snapshot, context);
    case "duplicate-saved-view": {
      const original = collection.views.find((view) => view.id === command.viewId);
      return original === undefined
        ? { ok: false, error: "not-found" }
        : addView(collection, command.name, original.snapshot, context);
    }
    case "rename-saved-view": {
      if (findSavedView(collection, command.viewId) === null) {
        return { ok: false, error: "not-found" };
      }
      const problem = nameProblem(collection, command.name, command.viewId);
      if (problem !== null) {
        return { ok: false, error: problem };
      }
      return changeView(collection, command.viewId, (view) => ({ ...view, name: command.name.trim(), updatedAt: context.now }));
    }
    case "update-saved-view": {
      const parsed = SavedViewSnapshotSchema.safeParse(command.snapshot);
      if (!parsed.success) {
        return { ok: false, error: "invalid-snapshot" };
      }
      return changeView(collection, command.viewId, (view) => ({ ...view, snapshot: parsed.data, updatedAt: context.now }));
    }
    case "delete-saved-view": {
      if (findSavedView(collection, command.viewId) === null) {
        return { ok: false, error: "not-found" };
      }
      return {
        ok: true,
        collection: {
          ...collection,
          defaultViewId: collection.defaultViewId === command.viewId ? null : collection.defaultViewId,
          views: collection.views.filter((view) => view.id !== command.viewId),
        },
        viewId: command.viewId,
      };
    }
    case "set-default-saved-view": {
      if (command.viewId !== null && findSavedView(collection, command.viewId) === null) {
        return { ok: false, error: "not-found" };
      }
      return { ok: true, collection: { ...collection, defaultViewId: command.viewId }, viewId: command.viewId };
    }
  }
}

/** One row of the list of saved views: what a view picker shows. */
export interface SavedViewSummary {
  readonly id: string;
  readonly name: string;
  readonly isDefault: boolean;
  readonly createdAt: number;
  readonly updatedAt: number;
}

/** The list of saved views, oldest first: the read model of a view picker. */
export function listSavedViews(collection: SavedViewCollection): SavedViewSummary[] {
  return collection.views.map((view) => ({
    id: view.id,
    name: view.name,
    isDefault: view.id === collection.defaultViewId,
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
  }));
}

/** The view with this id, or `null`. */
export function findSavedView(collection: SavedViewCollection, viewId: string): SavedView | null {
  return collection.views.find((view) => view.id === viewId) ?? null;
}

/** The view the grid opens with, or `null` for its own defaults. */
export function findDefaultSavedView(collection: SavedViewCollection): SavedView | null {
  return collection.defaultViewId === null ? null : findSavedView(collection, collection.defaultViewId);
}

/** What a view would restore of these preferences: the query, the column layout and the grouping. */
export function snapshotFromPreferences(preferences: GridPreferences): SavedViewSnapshot {
  return {
    query: { sorting: preferences.sorting, filters: preferences.filters, globalSearch: preferences.globalSearch },
    layout: { columns: preferences.columns, density: preferences.density },
    grouping: preferences.grouping,
  };
}

/**
 * The preferences with a view applied: its query, layout and grouping replace the current ones, and `viewId` names
 * it. Page size and pivot stay. Reconcile the result with the current columns, since a view can name a removed one.
 */
export function applySavedView(preferences: GridPreferences, view: SavedView): GridPreferences {
  const { query, layout, grouping } = view.snapshot;
  return {
    ...preferences,
    viewId: view.id,
    columns: layout.columns,
    density: layout.density,
    sorting: query.sorting,
    filters: query.filters,
    globalSearch: query.globalSearch,
    grouping,
  };
}
