import { createContext, type JSX, type ReactNode, useContext } from "react";

import type { ApiClient } from "./api-client.js";
import type { Api } from "./api.js";

const ApiClientContext = createContext<ApiClient | undefined>(undefined);

/**
 * Makes a client available to `useApi`. It does not provide the `QueryClient`, because on web and admin the router's
 * query integration does that.
 */
export function ApiProvider({ client, children }: { readonly client: ApiClient; readonly children: ReactNode }): JSX.Element {
  return <ApiClientContext value={client}>{children}</ApiClientContext>;
}

/** The client of the nearest `ApiProvider`. */
export function useApiClient(): ApiClient {
  const client = useContext(ApiClientContext);
  if (client === undefined) throw new Error("useApi and useApiClient need an <ApiProvider> above them");
  return client;
}

/** Every endpoint by name, for `useQuery(api.todos.list.queryOptions())` and the like. */
export function useApi(): Api {
  return useApiClient().api;
}
