// Only for the admin app: what `@repo/query` has, with the calls of the admin endpoints. Web and mobile never import it.
export type { AdminApi } from "./admin-api.js";
export { type AdminClient, createAdminClient } from "./admin-client.js";
export { AdminApiProvider, useAdminApi, useAdminClient } from "./admin-provider.js";
