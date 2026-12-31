import type { DownloadEndpoint } from "@repo/contracts";

import type { CallArgs, EndpointName, Runtime } from "../runtime.js";
import type { SendOptions } from "../transport/connection.js";

/** A file an endpoint answered with: its text, and what the contract says it is. */
export interface DownloadedFile {
  readonly text: string;
  /** The media type, such as `text/csv`. */
  readonly mediaType: string;
  /** The name to save it under. */
  readonly fileName: string;
}

/**
 * The calls of an endpoint that answers with a file, such as a grid's export. A file is not cached: each call asks for
 * it again, so it holds what is true when it is asked for.
 */
export interface DownloadCalls<TEndpoint extends DownloadEndpoint> {
  readonly endpoint: TEndpoint;
  /** The start of the key of this endpoint, as every endpoint has one. */
  pathKey(): EndpointName;
  /** Asks for the file. Cancel it with `signal`; every failure is a `RequestError`. */
  call(...args: CallArgs<TEndpoint, Pick<SendOptions, "signal">>): Promise<DownloadedFile>;
}

/** Builds the calls of an endpoint that answers with a file. */
export function downloadCalls<TEndpoint extends DownloadEndpoint>(
  { connection }: Runtime,
  name: EndpointName,
  endpoint: TEndpoint,
): DownloadCalls<TEndpoint> {
  return {
    endpoint,
    pathKey: (): EndpointName => name,
    call: async (...[input, options]): Promise<DownloadedFile> => {
      const text = await connection.download(endpoint, input, options ?? {});
      return { text, mediaType: endpoint.mediaType, fileName: endpoint.fileName };
    },
  };
}
