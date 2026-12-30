import { focusManager, hydrate, onlineManager } from "@tanstack/react-query";
import { persistQueryClientSubscribe } from "@tanstack/react-query-persist-client";

import { onlineAndFocused } from "../activity.js";
import { type ApiClient, type ApiClientConfig, type ClientPorts, createClientParts } from "../client-parts.js";
import type { CreateId, StateAdapter, StorageAdapter, StorageFailureNotifier } from "../ports.js";
import { toError } from "../request-error.js";
import { createSavedState, hasData, isWaitingChange, KEEP_MS } from "./saved-state.js";

export interface OfflineClientConfig extends ApiClientConfig {
  /** Required here, because Hermes may lack `crypto.randomUUID`. */
  readonly createId: CreateId;
  readonly storage: StorageAdapter;
  /** Whether the device is online. */
  readonly connectivity: StateAdapter;
  /** Whether the app is in the foreground. */
  readonly appState: StateAdapter;
  /** Change it when the form of cached data changes, for example with each release. Waiting changes are kept. */
  readonly cacheVersion: string;
  /** Told when the storage fails, because from then on changes may not survive a restart. */
  readonly onStorageFailed: StorageFailureNotifier;
}

/** A client that works without a connection. */
export interface OfflineClient extends ApiClient {
  /**
   * Restores what was stored, sends the changes that waited, and keeps storing until the returned function is called.
   * `onRestored` is called when the cache can be used. `OfflineProvider` does all this.
   */
  start(onRestored: () => void): () => void;
  /** Cancels every call and forgets all data and waiting changes, in memory and in storage, for when the user signs out. */
  clear(): Promise<void>;
}

/** Listens to nothing, which is how TanStack Query's managers are told to stop. */
function listenToNothing(): undefined {
  return undefined;
}

/**
 * Builds the client of a phone from the adapters it was given. Changes that may wait are sent one at a time in the order
 * they were made, also when the device is online, so that an edit can never overtake the change it builds on.
 */
export function createPersistentClient(config: OfflineClientConfig & ClientPorts): OfflineClient {
  const { storage, connectivity, appState, cacheVersion, onStorageFailed } = config;
  const { client, pendingChanges, showChange } = createClientParts(config, {
    queuesChanges: true,
    streamsAllowed: onlineAndFocused,
    // A result that leaves the memory also leaves the storage, so it must stay as long.
    gcTime: KEEP_MS,
  });
  const { queryClient } = client;
  const savedState = createSavedState({ storage, pendingChanges, cacheVersion, onStorageFailed });
  let restoring: Promise<void> | undefined;

  /** Puts what was stored into the cache, with the waiting changes visible. Unreadable storage means an empty start. */
  const restore = async (): Promise<void> => {
    try {
      const saved = await savedState.restoreClient();
      if (saved === undefined) return;

      hydrate(queryClient, saved.clientState);
      for (const change of queryClient.getMutationCache().findAll({ predicate: isWaitingChange })) showChange(change);
    } catch (error) {
      onStorageFailed(toError(error));
    }
  };

  return {
    ...client,
    start: (onRestored): (() => void) => {
      let stopSaving: (() => void) | undefined;
      let isStopped = false;

      onlineManager.setEventListener((setOnline): (() => void) => connectivity.subscribe(setOnline));
      focusManager.setEventListener((setFocused): (() => void) => appState.subscribe(setFocused));

      /** Runs once the cache is complete. Saving before that would overwrite what is still being read. */
      const continueRestored = (): void => {
        if (isStopped) return;

        stopSaving = persistQueryClientSubscribe({
          queryClient,
          persister: savedState,
          buster: cacheVersion,
          dehydrateOptions: { shouldDehydrateMutation: isWaitingChange, shouldDehydrateQuery: hasData },
        });
        onRestored();
        void queryClient.resumePausedMutations();
      };
      // Once per client: React may start, stop and start again, and restoring twice would send every change twice.
      restoring ??= restore();
      void restoring.then(continueRestored);

      return (): void => {
        isStopped = true;
        stopSaving?.();
        onlineManager.setEventListener(listenToNothing);
        focusManager.setEventListener(listenToNothing);
      };
    },
    clear: async (): Promise<void> => {
      await client.clear();
      await savedState.removeClient();
    },
  };
}
