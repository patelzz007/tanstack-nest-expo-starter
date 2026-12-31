import { contract, gridContract } from "@repo/contracts";
import { forwardToApi } from "@repo/query/proxy";
import { createFileRoute } from "@tanstack/react-router";

import { apiUrl } from "../../lib/api-url";
import { SITE } from "../../lib/site";

/**
 * How the browser reaches the API: every method, QUERY included, on the same address as the pages. The grids'
 * endpoints are named here, since the proxy forwards only what its contracts name.
 */
export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      ANY: ({ request }): Promise<Response> =>
        forwardToApi(request, {
          basePath: "/api",
          apiUrl: apiUrl(),
          publicOrigin: SITE.url,
          contracts: [contract, gridContract],
        }),
    },
  },
});
