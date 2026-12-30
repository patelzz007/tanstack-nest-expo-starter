// Where the client of a browser tab or a server render is made: the composition of the core with its adapters.
import { withStandardAdapters } from "./adapters/standard.js";
import { type ApiClient, type ApiClientConfig, BROWSER_MODE, createClientParts } from "./client-parts.js";

/**
 * Builds a client for a browser or for one server render. On a server make one per request: the cache holds what one
 * user may see. A change made while offline fails at once, because a browser tab has nowhere to keep it.
 */
export function createApiClient(config: ApiClientConfig): ApiClient {
  return createClientParts(withStandardAdapters(config), BROWSER_MODE).client;
}
