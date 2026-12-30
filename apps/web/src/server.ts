import { compressResponse } from "@repo/seo/compression";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

/** The server's entry: TanStack Start's own handler, with its responses compressed. */
export default createServerEntry({
  fetch: async (request: Request): Promise<Response> => compressResponse(request, await handler.fetch(request)),
});
