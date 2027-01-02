import type { DownloadEndpoint } from "@repo/contracts";

import type { CallArgs, EndpointName, Runtime } from "../runtime.js";
import type { SendOptions } from "../transport/connection.js";

/** A file an endpoint answered with: its bytes, its text, and what it is. */
export interface DownloadedFile {
  /** The file's text, read as UTF-8 (a CSV). */
  readonly text: string;
  /** The file's bytes, as they arrived (a workbook, a PDF, or the CSV with its byte order mark). */
  readonly bytes: Uint8Array;
  /** The media type, such as `text/csv`: the answer's, else the contract's. */
  readonly mediaType: string;
  /** The name to save it under: the answer's, else the contract's. */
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
      const { bytes, mediaType, fileName } = await connection.download(endpoint, input, options ?? {});
      return {
        text: new TextDecoder().decode(bytes),
        bytes,
        mediaType: mediaType ?? endpoint.mediaType,
        fileName: fileName ?? endpoint.fileName,
      };
    },
  };
}
