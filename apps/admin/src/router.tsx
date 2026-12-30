import { AdminApiProvider } from "@repo/query/admin";
import { createRouter as createTanStackRouter, type Router } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import type { ReactElement, ReactNode } from "react";

import { startApiClient } from "./lib/api-client";
import { routeTree } from "./routeTree.gen";

/**
 * Builds a fresh router; TanStack Start calls this once per server request and once in the browser. The API client is
 * made here too, so that one visitor's data cannot end up in the page of another.
 */
export function getRouter(): Router<typeof routeTree, "never", false> {
  const client = startApiClient();
  const router = createTanStackRouter({
    routeTree,
    context: { client },
    Wrap: ({ children }: { children: ReactNode }): ReactElement => (
      <AdminApiProvider client={client}>{children}</AdminApiProvider>
    ),

    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });
  // Sends the queries of the server's render to the browser, and provides the QueryClient to the components.
  setupRouterSsrQueryIntegration({ router, queryClient: client.queryClient });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
