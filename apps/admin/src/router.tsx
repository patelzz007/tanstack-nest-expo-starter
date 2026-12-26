import { createRouter as createTanStackRouter, type Router } from '@tanstack/react-router';

import { routeTree } from './routeTree.gen';

/** Builds a fresh router; TanStack Start calls this once per server request and once in the browser. */
export function getRouter(): Router<typeof routeTree, 'never', false> {
  const router = createTanStackRouter({
    routeTree,

    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
  });

  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
