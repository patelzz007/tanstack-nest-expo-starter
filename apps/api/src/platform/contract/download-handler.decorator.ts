import { Readable } from "node:stream";

import { applyDecorators, HttpCode, HttpStatus, RequestMapping, RequestMethod, StreamableFile } from "@nestjs/common";
import type { DownloadEndpoint, DownloadMethod, EndpointRequestInput } from "@repo/contracts";

import { documentEndpoint } from "./endpoint-docs.js";
import { EndpointInput } from "./endpoint-input.decorator.js";
import type { HandlerDecorator } from "./handler-decorator.js";

const REQUEST_METHODS: Readonly<Record<DownloadMethod, RequestMethod>> = {
  GET: RequestMethod.GET,
  QUERY: RequestMethod.QUERY,
};

/**
 * Makes a controller method the implementation of a download in the contract. The input is checked as for any
 * endpoint, before anything is written, so a bad request is still answered with the JSON error envelope. The method
 * returns `fileOf(…)`.
 */
export function DownloadHandler<TEndpoint extends DownloadEndpoint>(
  endpoint: TEndpoint,
): HandlerDecorator<EndpointRequestInput<TEndpoint>, StreamableFile | Promise<StreamableFile>> {
  const { method, path } = endpoint;

  return <TMethod>(target: object, name: string, descriptor: TypedPropertyDescriptor<TMethod>): void => {
    EndpointInput(endpoint)(target, name, 0);
    applyDecorators(
      RequestMapping({ path, method: REQUEST_METHODS[method] }),
      HttpCode(HttpStatus.OK),
      documentEndpoint(endpoint, { status: HttpStatus.OK, keyed: false }),
    )(target, name, descriptor);
  };
}

/** The content of a download: text chunks written as they are read, or the bytes of a whole file. */
export type DownloadContent =
  | { readonly kind: "text"; readonly chunks: Iterable<string> }
  | { readonly kind: "bytes"; readonly bytes: Uint8Array };

/** A file to answer with: its media type, the name to save it under, and its content. */
export interface DownloadFile {
  readonly mediaType: string;
  readonly fileName: string;
  readonly content: DownloadContent;
}

/**
 * The answer of a download of one of the files the endpoint may answer with. Text is sent as UTF-8 as it is read; bytes
 * (a workbook, a PDF) are sent as they are.
 */
export function downloadOf({ mediaType, fileName, content }: DownloadFile): StreamableFile {
  const disposition = `attachment; filename="${fileName}"`;
  return content.kind === "text"
    ? new StreamableFile(Readable.from(content.chunks), { type: `${mediaType}; charset=utf-8`, disposition })
    : new StreamableFile(content.bytes, { type: mediaType, disposition, length: content.bytes.byteLength });
}

/** The answer of a download: its text, written as it is read, with its media type and the name to save it under. */
export function fileOf(endpoint: DownloadEndpoint, chunks: Iterable<string>): StreamableFile {
  return downloadOf({ mediaType: endpoint.mediaType, fileName: endpoint.fileName, content: { kind: "text", chunks } });
}
