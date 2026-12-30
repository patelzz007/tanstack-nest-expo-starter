// Only for the admin app: what `@repo/query` has, with the admin endpoints. Web and mobile never import it.
export type { AdminApi } from "./admin-api.js";
export { type AdminClient, createAdminClient } from "./admin-client.js";
export { adminApi, useAdminClient } from "./admin-hooks.js";
export { AdminApiProvider } from "./admin-provider.js";
