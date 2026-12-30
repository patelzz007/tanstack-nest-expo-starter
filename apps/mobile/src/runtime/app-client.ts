// Where the phone's client is made: each port of `@repo/query` gets the phone's adapter.
import { createOfflineClient, type OfflineClient, type OfflineClientConfig } from "@repo/query/offline";
import Constants from "expo-constants";

import { registerTodoUpdates } from "../features/todos/application/todo-cache";
import { readApiUrl } from "../lib/env";
import { appState, connectivity, phoneFetch, phoneIds, phoneStorage } from "./phone-adapters";

/**
 * Builds the app's one client: the API's address, the phone's adapters, and how each change looks before the server has
 * confirmed it.
 */
export function createAppClient(reports: Pick<OfflineClientConfig, "onChangeFailed" | "onStorageFailed">): OfflineClient {
  const client = createOfflineClient({
    ...reports,
    baseUrl: readApiUrl(process.env.EXPO_PUBLIC_API_URL, __DEV__),
    fetch: phoneFetch,
    createId: phoneIds,
    storage: phoneStorage,
    connectivity,
    appState,
    // A release may change the form of the data, so each starts with an empty cache. Waiting changes are kept.
    cacheVersion: String(Constants.expoConfig?.version),
  });
  registerTodoUpdates(client);

  return client;
}
