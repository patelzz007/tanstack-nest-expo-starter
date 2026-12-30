// Where the client of a phone is made: the composition of the core with the adapters that the app passes in.
import { withStandardAdapters } from "../adapters/standard.js";
import { createPersistentClient, type OfflineClient, type OfflineClientConfig } from "./persistent-client.js";

/**
 * Builds the client of a phone. The app passes the phone's storage, sensors and ID maker; only `fetch` and the headers
 * may be left out. Changes that may wait are sent one at a time, in the order they were made.
 */
export function createOfflineClient(config: OfflineClientConfig): OfflineClient {
  return createPersistentClient(withStandardAdapters(config));
}
