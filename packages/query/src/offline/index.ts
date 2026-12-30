// What a phone needs besides `@repo/query`. It imports nothing from React Native: the app passes adapters for that.
export type { StateAdapter, StorageAdapter } from "./adapters.js";
export { createOfflineClient, type OfflineClient, type OfflineClientConfig } from "./offline-client.js";
export { OfflineProvider, useOnline, useWaitingChanges } from "./offline-provider.js";
