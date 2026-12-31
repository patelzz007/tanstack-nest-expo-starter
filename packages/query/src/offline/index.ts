// What a phone needs besides `@repo/query`. It imports nothing from React Native: the app passes adapters for that.
export type { StateAdapter, StorageAdapter } from "../ports.js";
export { createOfflineClient } from "./offline-client.js";
export { OfflineProvider, useOnline, useWaitingChanges } from "./offline-provider.js";
export type { OfflineClient, OfflineClientConfig } from "./persistent-client.js";
