// Where the client of the admin app is made: the composition of the core with its adapters.
import { withStandardAdapters } from "../adapters/standard.js";
import { type ApiClient, type ApiClientConfig, BROWSER_MODE, createClientParts } from "../client-parts.js";
import { ADMIN_RESOURCE, type AdminApi, createAdminApi } from "./admin-api.js";

/** A client that can also call the admin endpoints. */
export interface AdminClient extends ApiClient {
  readonly adminApi: AdminApi;
}

/**
 * Builds the client of the admin app, for a browser or for one server render, as `createApiClient` does. An admin change
 * also refreshes the todos, and a change to a todo also refreshes the overview, the activity and the trash.
 *
 * On a server that calls the API directly, pass `headers: () => adminHeaders(key)`. In a browser there is no key: the
 * proxy adds it.
 */
export function createAdminClient(config: ApiClientConfig): AdminClient {
  const { client, runtime } = createClientParts(withStandardAdapters(config), {
    ...BROWSER_MODE,
    linkedResources: ["todos", ADMIN_RESOURCE],
  });

  return { ...client, adminApi: createAdminApi(runtime) };
}
