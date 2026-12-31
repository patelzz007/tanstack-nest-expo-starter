/** Server only: it uses Node's zlib, which the browser does not have. */
import { pipeline, Readable } from "node:stream";
import { constants, createGzip, type Gzip } from "node:zlib";

import { z } from "zod";

/** Not `text/event-stream`: a live stream is made of small messages that must arrive at once, and it never ends. */
const COMPRESSIBLE = /^(?:text\/(?!event-stream)|application\/(?:json|xml|ld\+json))/;
const ACCEPTS_GZIP = /\bgzip\b(?!\s*;\s*q=0(?:\.0+)?(?![.\d]))/;

const BytesSchema = z.instanceof(Uint8Array);

/** Gzip's output as the body of a response. Cancelling the response stops the compression and its source. */
function bodyOf(gzip: Gzip): ReadableStream<Uint8Array> {
  const chunks = gzip[Symbol.asyncIterator]();

  return new ReadableStream<Uint8Array>({
    pull: async (controller): Promise<void> => {
      const next = await chunks.next();
      if (next.done === true) controller.close();
      else controller.enqueue(BytesSchema.parse(next.value));
    },
    cancel: (): void => {
      gzip.destroy();
    },
  });
}

/**
 * Gzips a server-rendered response for a client that accepts it. A page can be large, and a slow connection downloads
 * all of it before it paints, so this decides how fast a page appears. Each chunk is flushed as it arrives, so that a
 * streamed page still shows its shell before the rest is ready.
 */
export function compressResponse(request: Request, response: Response): Response {
  const compressible = COMPRESSIBLE.test(response.headers.get("content-type") ?? "");
  if (response.body === null || !compressible || response.headers.has("content-encoding")) return response;

  const headers = new Headers(response.headers);
  headers.append("vary", "accept-encoding");
  if (!ACCEPTS_GZIP.test(request.headers.get("accept-encoding") ?? "")) {
    return new Response(response.body, { status: response.status, headers });
  }

  headers.set("content-encoding", "gzip");
  headers.delete("content-length");
  const gzip = createGzip({ flush: constants.Z_SYNC_FLUSH });
  // A failure on either side destroys both streams, and reaches the reader of the response through `gzip`.
  pipeline(Readable.from(response.body), gzip, (): void => {});

  return new Response(bodyOf(gzip), { status: response.status, headers });
}
