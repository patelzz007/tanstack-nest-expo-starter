import { AuthGatewayProvider } from "@repo/auth/react";
import { ApiProvider } from "@repo/query";
import { connectRouter } from "@repo/query/router";
import { createRouter as createTanStackRouter, type Router } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

import { startAuthGateway } from "./features/auth/infrastructure/auth-gateway";
import { startDemoGuide } from "./features/auth/infrastructure/demo-guide";
import { startApiClient } from "./lib/api-client";
import { routeTree } from "./routeTree.gen";

/**
 * Builds a fresh router; TanStack Start calls this once per server request and once in the browser. The API client and
 * the auth gateway are made here too, so that one visitor's data or session cannot end up in the page of another.
 */
export function getRouter(): Router<typeof routeTree, "never", false> {
  const client = startApiClient();
  const auth = startAuthGateway();
  const router = createTanStackRouter({
    routeTree,
    // The session is not kept here: the root route reads it before every page, so it is never out of date.
    context: { client, auth, demo: startDemoGuide(auth.mode) },
    Wrap: ({ children }: { children: ReactNode }): ReactElement => (
      <ApiProvider client={client}>
        <AuthGatewayProvider gateway={auth}>{children}</AuthGatewayProvider>
      </ApiProvider>
    ),

    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });
  connectRouter(router, client);

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
