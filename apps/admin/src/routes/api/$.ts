import { contract } from "@repo/contracts";
import { adminContract, adminHeaders } from "@repo/contracts/admin";
import { forwardToApi } from "@repo/query/proxy";
import { createFileRoute } from "@tanstack/react-router";

import { apiUrl } from "../../lib/api-url";
import { SITE } from "../../lib/site";

/**
 * How the browser reaches the API: every method, QUERY included, on the same address as the pages. The key of the admin
 * endpoints is added here, so the browser can use them without having it.
 */
export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      ANY: ({ request }): Promise<Response> =>
        forwardToApi(request, {
          basePath: "/api",
          apiUrl: apiUrl(),
          publicOrigin: SITE.url,
          contracts: [contract, adminContract],
          authenticate: (): Record<string, string> => adminHeaders(process.env["ADMIN_API_KEY"]),
        }),
    },
  },
});
