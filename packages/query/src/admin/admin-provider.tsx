import type { JSX, ReactNode } from "react";

import { ApiProvider } from "../api-provider.js";
import type { AdminClient } from "./admin-client.js";
import { AdminClientContext } from "./admin-hooks.js";

/** Makes an admin client available to the hooks of `adminApi`, and to all others as `ApiProvider` does. */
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
