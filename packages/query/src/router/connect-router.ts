import type { AnyRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import type { ApiClient } from "../client-parts.js";
import { RequestError } from "../request-error.js";

/**
 * Prepares a client for pages that a server renders, and has the router send what was fetched for a page to the browser
 * with it. Call it once for every router, before it loads anything. `ApiProvider` goes in the router's `Wrap`.
 */
export function connectRouter(router: AnyRouter, { queryClient }: ApiClient): void {
  const { queries, ...others } = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    ...others,
    // Loaders do the fetching. A failure is shown with a way to try again, not as if it were still loading.
    queries: { ...queries, retryOnMount: false },
    // Our own errors are made to be shown. Any other could reveal something about the server.
    dehydrate: { shouldRedactErrors: (error): boolean => !(error instanceof RequestError) },
  });
  // `ApiProvider` already provides the `QueryClient`.
  setupRouterSsrQueryIntegration({ router, queryClient, wrapQueryClient: false });
}
