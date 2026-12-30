import type { adminContract } from "@repo/contracts/admin";
import { createContext } from "react";

import type { ApiHooksOf } from "../api-hooks.js";
import { useProvided } from "../client-context.js";
import { hooksFor } from "../hooks.js";
import type { AdminClient } from "./admin-client.js";

/** Holds the client that `AdminApiProvider` was given. */
export const AdminClientContext = createContext<AdminClient | undefined>(undefined);
AdminClientContext.displayName = "AdminApiProvider";

/** The client of the nearest `AdminApiProvider`, for what the hooks of `api` and `adminApi` do not do. */
export function useAdminClient(): AdminClient {
  return useProvided(AdminClientContext);
}

const { read, page, change } = hooksFor(AdminClientContext);

/** The hooks of every admin endpoint, as `api` has those of the others: `adminApi.overview.useQuery()`. */
export const adminApi: ApiHooksOf<typeof adminContract>["admin"] = {
  overview: read((client) => client.adminApi.overview),
  activity: page((client) => client.adminApi.activity),
  trash: page((client) => client.adminApi.trash),
  restore: change((client) => client.adminApi.restore),
  purge: change((client) => client.adminApi.purge),
  lock: change((client) => client.adminApi.lock),
  unlock: change((client) => client.adminApi.unlock),
  reset: change((client) => client.adminApi.reset),
};
