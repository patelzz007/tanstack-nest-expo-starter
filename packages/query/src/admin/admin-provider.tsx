import { createContext, type JSX, type ReactNode, useContext } from "react";

import { ApiProvider } from "../api-provider.js";
import type { AdminApi } from "./admin-api.js";
import type { AdminClient } from "./admin-client.js";

const AdminClientContext = createContext<AdminClient | undefined>(undefined);

/** Makes an admin client available to `useAdminApi`, and to `useApi` as `ApiProvider` does. */
export function AdminApiProvider({
  client,
  children,
}: {
  readonly client: AdminClient;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <AdminClientContext value={client}>
      <ApiProvider client={client}>{children}</ApiProvider>
    </AdminClientContext>
  );
}

/** The client of the nearest `AdminApiProvider`. */
export function useAdminClient(): AdminClient {
  const client = useContext(AdminClientContext);
  if (client === undefined) throw new Error("useAdminApi and useAdminClient need an <AdminApiProvider> above them");
  return client;
}

/** Every admin endpoint by name, for `useQuery(adminApi.overview.queryOptions())` and the like. */
export function useAdminApi(): AdminApi {
  return useAdminClient().adminApi;
}
