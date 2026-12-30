import { NOINDEX_DIRECTIVE } from "@repo/seo";
import { compressResponse } from "@repo/seo/compression";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

/**
 * The same response, with an `X-Robots-Tag` header that keeps it out of search results. The header covers what a meta
 * tag cannot, such as a redirect, the sitemap or an API answer, so no admin address is indexed whatever it returns.
 */
function noindexed(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("x-robots-tag", NOINDEX_DIRECTIVE);

  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** The server's entry: TanStack Start's own handler, with its responses kept out of search results and compressed. */
export default createServerEntry({
  fetch: async (request: Request): Promise<Response> => compressResponse(request, noindexed(await handler.fetch(request))),
});
