import AsyncStorage from "@react-native-async-storage/async-storage";
import { createOfflineClient, type OfflineClient, type OfflineClientConfig } from "@repo/query/offline";
import Constants from "expo-constants";
import { randomUUID } from "expo-crypto";
import { fetch } from "expo/fetch";

import { registerTodoUpdates } from "../features/todos/model/todo-cache";
import { readApiUrl } from "../lib/env";
import { appState, connectivity } from "./device-state";

/**
 * Builds the app's one client: the API's address, the phone's storage and sensors, and how each change looks before the
 * server has confirmed it. Expo's `fetch` is named here because React Native's own cannot stream a response.
 */
export function createAppClient(reports: Pick<OfflineClientConfig, "onChangeFailed" | "onStorageFailed">): OfflineClient {
  const client = createOfflineClient({
    ...reports,
    baseUrl: readApiUrl(process.env.EXPO_PUBLIC_API_URL, __DEV__),
    fetch,
    createId: randomUUID,
    storage: AsyncStorage,
    connectivity,
    appState,
    // A release may change the form of the data, so each starts with an empty cache. Waiting changes are kept.
    cacheVersion: String(Constants.expoConfig?.version),
  });
  registerTodoUpdates(client);

  return client;
}
