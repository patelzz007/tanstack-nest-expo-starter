import { type Context, createContext, useContext } from "react";

import type { ApiClient } from "./client-parts.js";

/** Holds the client that `ApiProvider` was given. */
export const ApiClientContext = createContext<ApiClient | undefined>(undefined);
ApiClientContext.displayName = "ApiProvider";

/** The client that the nearest provider of a context holds. */
export function useProvided<TClient>(context: Context<TClient | undefined>): TClient {
  const client = useContext(context);
  if (client === undefined) throw new Error(`This hook needs an <${context.displayName}> above it`);
  return client;
}

/** The client of the nearest `ApiProvider`, for what the hooks of `api` do not do. */
export function useApiClient(): ApiClient {
  return useProvided(ApiClientContext);
}
