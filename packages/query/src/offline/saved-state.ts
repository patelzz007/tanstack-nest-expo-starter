import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { type DehydratedState, type Mutation, type Query } from "@tanstack/react-query";
import { type PersistedClient, type Persister, removeOldestQuery } from "@tanstack/react-query-persist-client";
import { z } from "zod";

import type { PendingChanges } from "../cache/pending-changes.js";
import { CommandContextSchema, QUEUE_SCOPE } from "../commands/command-calls.js";
import type { StorageAdapter, StorageFailureNotifier } from "../ports.js";

const STORAGE_KEY = "repo-query-cache";
const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a result may be shown without having been fetched again. */
export const KEEP_MS = 14 * DAY_MS;
/** The most results that are stored. Android cannot read back an entry of more than 2 MB. */
const MAX_RESULTS = 50;
/** Short, because a change that is not written yet is lost when the app is killed. */
const WRITE_INTERVAL_MS = 100;

type SavedResult = DehydratedState["queries"][number];
type SavedChange = DehydratedState["mutations"][number];

/** A stored result, completed with the state of one that was fetched and may be out of date. */
const SavedResultSchema = z
  .object({
    queryHash: z.string(),
    queryKey: z.array(z.json()),
    queryType: z.literal("infinite").optional(),
    state: z.object({ data: z.json(), dataUpdatedAt: z.number() }),
  })
  .transform(({ state, ...query }): SavedResult => ({
    ...query,
    dehydratedAt: state.dataUpdatedAt,
    state: {
      ...state,
      dataUpdateCount: 1,
      error: null,
      errorUpdateCount: 0,
      errorUpdatedAt: 0,
      fetchFailureCount: 0,
      fetchFailureReason: null,
      fetchMeta: null,
      // Fetched again as soon as it is used, however young it is.
      isInvalidated: true,
      status: "success",
      fetchStatus: "idle",
    },
  }));

/**
 * A stored change, completed with the state of one that waits. One that was being sent when the app was killed waits
 * again: nobody knows whether it arrived, and its key makes sending it twice harmless.
 */
const SavedChangeSchema = z
  .object({
    mutationKey: z.array(z.string()),
    meta: z.record(z.string(), z.json()).optional(),
    state: z.object({
      variables: z.json().optional(),
      submittedAt: z.number(),
      context: CommandContextSchema.optional(),
    }),
  })
  .transform(({ mutationKey, meta, state: { variables, submittedAt, context } }): SavedChange => ({
    mutationKey,
    scope: QUEUE_SCOPE,
    // The function that sends a change sees its `meta` and not its context.
    meta: { ...meta, ...context },
    state: {
      variables,
      submittedAt,
      context,
      data: undefined,
      error: null,
      failureCount: 0,
      failureReason: null,
      isPaused: true,
      status: "pending",
    },
  }));

const SavedClientSchema = z.object({
  buster: z.string(),
  timestamp: z.number(),
  clientState: z.object({ mutations: z.array(SavedChangeSchema), queries: z.array(SavedResultSchema) }),
});

/** Which changes are stored: those that may wait and that the server has not answered. */
export function isWaitingChange({
  options,
  state,
}: Pick<Mutation, "options"> & { readonly state: Pick<Mutation["state"], "status"> }): boolean {
  return state.status === "pending" && options.scope?.id === QUEUE_SCOPE.id;
}

/** Which results are stored: all with data. A failed refresh does not make the data it kept worthless. */
export function hasData({ state }: Pick<Query, "state">): boolean {
  return state.data !== undefined;
}

export interface SavedStateConfig {
  readonly storage: StorageAdapter;
  readonly pendingChanges: PendingChanges;
  /** Stored results of another version are dropped, because their form may differ. Waiting changes are kept. */
  readonly cacheVersion: string;
  readonly onStorageFailed: StorageFailureNotifier;
}

/**
 * Stores the cache and the waiting changes. Results are stored as the server gave them, without the waiting changes on
 * top, so that after a restart a change can still be taken back when the server refuses it.
 */
export function createSavedState({ storage, pendingChanges, cacheVersion, onStorageFailed }: SavedStateConfig): Persister {
  /** Reads what was stored, and leaves out results that are too old or of another version. */
  const deserialize = (text: string): PersistedClient => {
    const { buster, timestamp, clientState } = SavedClientSchema.parse(JSON.parse(text));
    const oldest = Date.now() - KEEP_MS;
    const queries = clientState.queries.filter(({ state }): boolean => buster === cacheVersion && state.dataUpdatedAt >= oldest);

    return { buster, timestamp, clientState: { ...clientState, queries } };
  };

  const persister = createAsyncStoragePersister({
    storage,
    key: STORAGE_KEY,
    throttleTime: WRITE_INTERVAL_MS,
    deserialize,
    // A write fails when the storage is full. Results can be fetched again and changes cannot, so results go first.
    retry: (attempt): PersistedClient | undefined => {
      const smaller = removeOldestQuery(attempt);
      if (smaller === undefined) onStorageFailed(attempt.error);
      return smaller;
    },
  });

  return {
    ...persister,
    persistClient: ({ clientState, ...saved }): ReturnType<Persister["persistClient"]> => {
      const queries = clientState.queries
        .map((query): SavedResult => ({ ...query, state: { ...query.state, ...pendingChanges.serverState(query.queryHash) } }))
        .filter(hasData);
      // Sorted in place (a statement), not with `toSorted`, which Hermes may lack. `queries` is this function's own list.
      queries.sort((a, b): number => b.state.dataUpdatedAt - a.state.dataUpdatedAt);

      return persister.persistClient({ ...saved, clientState: { ...clientState, queries: queries.slice(0, MAX_RESULTS) } });
    },
  };
}
