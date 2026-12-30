import { adminContract } from "@repo/contracts/admin";

import type { ApiOf } from "../api.js";
import { changeCalls } from "../changes.js";
import { pageCalls, readCalls } from "../reads.js";
import type { Runtime } from "../runtime.js";

/** The resource all admin endpoints belong to. Every key of theirs starts with it. */
export const ADMIN_RESOURCE = "admin";

/** Every admin endpoint by name. */
export type AdminApi = ApiOf<typeof adminContract>["admin"];

/** Builds the calls of the admin endpoints, one line for each, as `createApi` does. */
export function createAdminApi(runtime: Runtime): AdminApi {
  const { admin } = adminContract;

  return {
    pathKey: (): readonly ["admin"] => [ADMIN_RESOURCE],
    overview: readCalls(runtime, [ADMIN_RESOURCE, "overview"], admin.overview),
    activity: pageCalls(runtime, [ADMIN_RESOURCE, "activity"], admin.activity),
    trash: pageCalls(runtime, [ADMIN_RESOURCE, "trash"], admin.trash),
    restore: changeCalls(runtime, [ADMIN_RESOURCE, "restore"], admin.restore),
    purge: changeCalls(runtime, [ADMIN_RESOURCE, "purge"], admin.purge),
    lock: changeCalls(runtime, [ADMIN_RESOURCE, "lock"], admin.lock),
    unlock: changeCalls(runtime, [ADMIN_RESOURCE, "unlock"], admin.unlock),
    reset: changeCalls(runtime, [ADMIN_RESOURCE, "reset"], admin.reset),
  };
}
