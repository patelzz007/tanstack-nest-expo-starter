import { QueryClientProvider } from "@tanstack/react-query";
import type { JSX, ReactNode } from "react";

import type { ApiClient } from "./api-client.js";
import { ApiClientContext } from "./client-context.js";

/** Makes a client available to every hook of this package. */
export function ApiProvider({ client, children }: { readonly client: ApiClient; readonly children: ReactNode }): JSX.Element {
  return (
    <ApiClientContext value={client}>
      <QueryClientProvider client={client.queryClient}>{children}</QueryClientProvider>
    </ApiClientContext>
  );
}
