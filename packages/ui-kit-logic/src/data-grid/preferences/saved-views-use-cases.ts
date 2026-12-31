// The saved-views use cases: queries that list and find one person's views, and one handler that runs a command on
// them, through the GridPreferencesStore port. Each command loads the collection, applies the pure command handler and
// saves the result; commands and queries on one service run one after another, so two quick commands never lose an
// update between them. Stored views that cannot be read are discarded with a warning; views written by a newer grid,
// or a store that cannot be read, are never overwritten.

import { z } from "zod";

import type { GridClock, GridIdGenerator } from "../ports/grid-ports";
import { parseStoredJson } from "./preferences-codec";
import type { GridPreferencesScope } from "./preferences-document";
import { gridPreferencesKey, type GridPreferencesDependencies } from "./preferences-use-cases";
import { savedViewsDiscardedWarning, storeFailedWarning } from "./preferences-warnings";
import {
  applySavedViewCommand,
  createEmptySavedViewCollection,
  findDefaultSavedView,
  findSavedView,
  listSavedViews,
  SAVED_VIEWS_VERSION,
  SavedViewCollectionSchema,
  type SavedView,
  type SavedViewCollection,
  type SavedViewCommand,
  type SavedViewError,
  type SavedViewSummary,
} from "./saved-views";

/** The ports the saved-views use cases need: the store and warnings, a clock and an id generator. */
export interface SavedViewsDependencies extends GridPreferencesDependencies {
  readonly clock: GridClock;
  readonly ids: GridIdGenerator;
}

/** The store key of a person's saved views on a grid, beside the key of their preferences. */
export function savedViewsKey(scope: GridPreferencesScope): string {
  return `${gridPreferencesKey(scope)}#saved-views`;
}

/** What a saved-view command did: the view it touched, or why it was refused. Never the collection itself. */
export type SavedViewCommandResult =
  | { readonly ok: true; readonly viewId: string | null }
  /** A domain refusal, `store-failed` when the store refused, or `unsupported-version` for views a newer grid wrote. */
  | { readonly ok: false; readonly error: SavedViewError | "store-failed" | "unsupported-version" };

/** One person's saved views on one grid. */
export interface SavedViewsService {
  /** The views, oldest first, for a view picker. */
  list(): Promise<SavedViewSummary[]>;
  /** One view, or `null`. */
  get(viewId: string): Promise<SavedView | null>;
  /** The view the grid opens with, or `null`. */
  getDefault(): Promise<SavedView | null>;
  /** Runs one command. Never rejects. */
  execute(command: SavedViewCommand): Promise<SavedViewCommandResult>;
}

/** The collection as loaded, and whether a command may overwrite it. */
type LoadedSavedViews =
  | { readonly writable: true; readonly collection: SavedViewCollection }
  | {
      readonly writable: false;
      readonly collection: SavedViewCollection;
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

/** Runs one operation after another, so a command never interleaves with another on the same views. */
function createQueue(): <TResult>(operation: () => Promise<TResult>) => Promise<TResult> {
  let tail: Promise<void> = Promise.resolve();
  return <TResult>(operation: () => Promise<TResult>): Promise<TResult> => {
    const run = tail.then(operation);
    tail = run.then(settled, settled);
    return run;
  };
}

/** Creates the saved-views service of one person on one grid. */
export function createSavedViewsService(dependencies: SavedViewsDependencies, scope: GridPreferencesScope): SavedViewsService {
  const key = savedViewsKey(scope);
  const empty = createEmptySavedViewCollection(scope);
  const enqueue = createQueue();

  /** Reads the stored collection, warning about anything it has to discard. */
  async function load(): Promise<LoadedSavedViews> {
    let text: string | null;
    try {
      text = await dependencies.store.get(key);
    } catch (error) {
      dependencies.warnings.warn(storeFailedWarning(scope.gridId, "read", errorOf(error)));
      return { writable: false, collection: empty, error: "store-failed" };
    }
    if (text === null) {
      return { writable: true, collection: empty };
    }
    const json = parseStoredJson(text);
    if (!json.ok) {
      dependencies.warnings.warn(savedViewsDiscardedWarning(scope.gridId, json.reason));
      return { writable: true, collection: empty };
    }
    const probe = VersionProbeSchema.safeParse(json.value);
    if (probe.success && (probe.data.version ?? 0) > SAVED_VIEWS_VERSION) {
      dependencies.warnings.warn(savedViewsDiscardedWarning(scope.gridId, "newer-version"));
      return { writable: false, collection: empty, error: "unsupported-version" };
    }
    const parsed = SavedViewCollectionSchema.safeParse(json.value);
    if (!parsed.success) {
      dependencies.warnings.warn(savedViewsDiscardedWarning(scope.gridId, probe.success ? "invalid" : "unrecognised"));
      return { writable: true, collection: empty };
    }
    if (parsed.data.gridId !== scope.gridId) {
      dependencies.warnings.warn(savedViewsDiscardedWarning(scope.gridId, "other-grid"));
      return { writable: true, collection: empty };
    }
    return { writable: true, collection: parsed.data };
  }

  /** Loads, applies the command and saves. */
  async function execute(command: SavedViewCommand): Promise<SavedViewCommandResult> {
    const loaded = await load();
    if (!loaded.writable) {
      return { ok: false, error: loaded.error };
    }
    const transition = applySavedViewCommand(loaded.collection, command, {
      now: dependencies.clock.now(),
      newViewId: dependencies.ids.next(),
    });
    if (!transition.ok) {
      return transition;
    }
    try {
      await dependencies.store.set(key, JSON.stringify(transition.collection));
      return { ok: true, viewId: transition.viewId };
    } catch (error) {
      dependencies.warnings.warn(storeFailedWarning(scope.gridId, "write", errorOf(error)));
      return { ok: false, error: "store-failed" };
    }
  }

  return {
    list: (): Promise<SavedViewSummary[]> => enqueue(async () => listSavedViews((await load()).collection)),
    get: (viewId: string): Promise<SavedView | null> => enqueue(async () => findSavedView((await load()).collection, viewId)),
    getDefault: (): Promise<SavedView | null> => enqueue(async () => findDefaultSavedView((await load()).collection)),
    execute: (command: SavedViewCommand): Promise<SavedViewCommandResult> => enqueue(() => execute(command)),
  };
}
