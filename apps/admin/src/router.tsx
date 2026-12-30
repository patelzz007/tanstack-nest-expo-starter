import { AuthGatewayProvider } from "@repo/auth/react";
import { AdminApiProvider } from "@repo/query/admin";
import { connectRouter } from "@repo/query/router";
import { createRouter as createTanStackRouter, type Router } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

import { startAuthGateway } from "./features/auth/infrastructure/auth-gateway";
import { startDemoGuide } from "./features/auth/infrastructure/demo-guide";
import { startApiClient } from "./lib/api-client";
import { routeTree } from "./routeTree.gen";

/**
 * Builds a fresh router; TanStack Start calls this once per server request and once in the browser. The API client is
 * made here too, and so is the gateway that reads the visitor's session, so that one visitor's data or session cannot
 * end up in the page of another.
 */
export function getRouter(): Router<typeof routeTree, "never", false> {
  const client = startApiClient();
  const auth = startAuthGateway();
  const router = createTanStackRouter({
    routeTree,
    context: { client, auth, demo: startDemoGuide(auth.mode) },
    Wrap: ({ children }: { children: ReactNode }): ReactElement => (
      <AuthGatewayProvider gateway={auth}>
        <AdminApiProvider client={client}>{children}</AdminApiProvider>
      </AuthGatewayProvider>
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
