import type { ServerEntry } from "../src/testing.js";

/** A stand-in for a built server, which echoes the path it was asked for. */
const server: ServerEntry = {
  fetch: (request: Request): Response => new Response(`served ${new URL(request.url).pathname}`),
};

export default server;
