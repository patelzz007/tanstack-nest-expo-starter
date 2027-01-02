import { z } from "zod";

import type { Output, OutputShape } from "./envelope.js";
import type { HttpMethod } from "./method.js";
import type { UploadRules } from "./upload.js";

/** A path with its variable parts marked by a colon, such as `/todos/:id`. */
export type RoutePath = `/${string}`;

/** The parts of a request an endpoint reads. An endpoint lists only those it has. */
export type InputParts = {
  readonly params?: z.ZodType;
  readonly query?: z.ZodType;
  readonly body?: z.ZodType;
};

/** What every kind of endpoint has. The type parameters keep the literal types, so that consumers need no casts. */
interface EndpointBase<
  TKind extends string,
  TMethod extends HttpMethod,
  TPath extends RoutePath,
  TShape extends OutputShape,
  TInput extends InputParts,
  TOutput extends z.ZodType,
  TQueueable extends boolean,
> {
  readonly kind: TKind;
  readonly method: TMethod;
  readonly path: TPath;
  readonly shape: TShape;
  /** Parses `{ params, query, body }` in one go, with only the parts this endpoint has. */
  readonly input: z.ZodObject<TInput>;
  /** `parse` turns the JSON on the wire into what a caller receives, `encode` turns what a handler returns into that JSON. */
  readonly output: TOutput;
  /** Whether a change made offline may wait and be sent later. */
  readonly queueable: TQueueable;
}

/** A request with one JSON response. */
export interface HttpEndpoint<
  TMethod extends HttpMethod = HttpMethod,
  TPath extends RoutePath = RoutePath,
  TShape extends OutputShape = OutputShape,
  TInput extends InputParts = InputParts,
  TOutput extends z.ZodType = z.ZodType,
  TQueueable extends boolean = boolean,
> extends EndpointBase<"http", TMethod, TPath, TShape, TInput, TOutput, TQueueable> {}

/** A Server-Sent Events stream. `output` describes one event; events have no envelope. */
export interface StreamEndpoint<
  TPath extends RoutePath = RoutePath,
  TInput extends InputParts = InputParts,
  TOutput extends z.ZodType = z.ZodType,
> extends EndpointBase<"stream", "GET", TPath, "event", TInput, TOutput, false> {}

/** A `multipart/form-data` request that carries one file, with one JSON response. */
export interface UploadEndpoint<
  TPath extends RoutePath = RoutePath,
  TShape extends OutputShape = OutputShape,
  TInput extends InputParts = InputParts,
  TOutput extends z.ZodType = z.ZodType,
> extends EndpointBase<"upload", "POST", TPath, TShape, TInput, TOutput, false> {
  readonly file: UploadRules;
}

/** The methods that may answer with a file: a file is read, never changed. */
export type DownloadMethod = "GET" | "QUERY";

/**
 * A request whose answer is a file, written as it is read, such as a CSV export. `output` describes the file's text; a
 * failure is the JSON error envelope, as for every endpoint. The answer has no envelope, so a batch cannot carry it.
 */
export interface DownloadEndpoint<
  TMethod extends DownloadMethod = DownloadMethod,
  TPath extends RoutePath = RoutePath,
  TInput extends InputParts = InputParts,
  TOutput extends z.ZodType = z.ZodType,
> extends EndpointBase<"download", TMethod, TPath, "file", TInput, TOutput, false> {
  /** The media type of the file, such as `text/csv`: what it answers with unless the request asks for another. */
  readonly mediaType: string;
  /** Every media type it may answer with, `mediaType` first: a request may ask for a workbook or a PDF, say. */
  readonly mediaTypes: readonly string[];
  /** The name a browser saves it under, unless the answer names its own. */
  readonly fileName: string;
}

export type Endpoint = HttpEndpoint | StreamEndpoint | UploadEndpoint | DownloadEndpoint;

/** Endpoints by resource and action: `contract.todos.byId`. */
export type ContractTree = Readonly<Record<string, Readonly<Record<string, Endpoint>>>>;

/** What a caller passes: `{ params, query, body }` before defaults are filled in. */
export type EndpointInput<TEndpoint extends Endpoint> = z.input<TEndpoint["input"]>;

/** What a handler receives: the same input after parsing. */
export type EndpointRequestInput<TEndpoint extends Endpoint> = z.output<TEndpoint["input"]>;

/** What a handler returns and a caller receives: an item, a `Page`, or one event of a stream. */
export type EndpointOutput<TEndpoint extends Endpoint> = z.output<TEndpoint["output"]>;

/** The JSON a successful response, or one event of a stream, consists of. */
export type EndpointWireOutput<TEndpoint extends Endpoint> = z.input<TEndpoint["output"]>;

/**
 * The arguments of a call: the input, which may be left out when every part of it is optional. The second test is for
 * an endpoint without any parts, whose input is an empty object.
 */
export type EndpointArgs<TEndpoint extends Endpoint> =
  Partial<EndpointInput<TEndpoint>> extends EndpointInput<TEndpoint>
    ? [input?: EndpointInput<TEndpoint>]
    : string extends keyof EndpointInput<TEndpoint>
      ? [input?: EndpointInput<TEndpoint>]
      : [input: EndpointInput<TEndpoint>];

/** Defines a request with one JSON response. `output` is `item(schema)` or `page(schema)`. */
export function defineHttp<
  TMethod extends HttpMethod,
  TPath extends RoutePath,
  TShape extends OutputShape,
  TInput extends InputParts,
  TOutput extends z.ZodType,
  const TQueueable extends boolean,
>(definition: {
  method: TMethod;
  path: TPath;
  input: TInput;
  output: Output<TShape, TOutput>;
  queueable: TQueueable;
}): HttpEndpoint<TMethod, TPath, TShape, TInput, TOutput, TQueueable> {
  const { method, path, input, output, queueable } = definition;

  return { kind: "http", method, path, shape: output.shape, input: z.object(input), output: output.schema, queueable };
}

/** Defines a stream of events. It has no body, because it is opened with GET. */
export function defineStream<
  TPath extends RoutePath,
  TInput extends Omit<InputParts, "body">,
  TOutput extends z.ZodType,
>(definition: { path: TPath; input: TInput; event: TOutput }): StreamEndpoint<TPath, TInput, TOutput> {
  const { path, input, event } = definition;

  return { kind: "stream", method: "GET", path, shape: "event", input: z.object(input), output: event, queueable: false };
}

/** Defines an upload of one file. It has no `body` part, because the file is the body. */
export function defineUpload<
  TPath extends RoutePath,
  TShape extends OutputShape,
  TInput extends Omit<InputParts, "body">,
  TOutput extends z.ZodType,
>(definition: {
  path: TPath;
  input: TInput;
  file: UploadRules;
  output: Output<TShape, TOutput>;
}): UploadEndpoint<TPath, TShape, TInput, TOutput> {
  const { path, input, file, output } = definition;

  return {
    kind: "upload",
    method: "POST",
    path,
    shape: output.shape,
    input: z.object(input),
    output: output.schema,
    queueable: false,
    file,
  };
}

/**
 * Defines a request that answers with a file. Its input is read as a JSON endpoint's is. `otherMediaTypes` are the other
 * files it may answer with, as a request asks (an export as a workbook or a PDF).
 */
export function defineDownload<TMethod extends DownloadMethod, TPath extends RoutePath, TInput extends InputParts>(definition: {
  method: TMethod;
  path: TPath;
  input: TInput;
  mediaType: string;
  otherMediaTypes?: readonly string[];
  fileName: string;
}): DownloadEndpoint<TMethod, TPath, TInput, z.ZodString> {
  const { method, path, input, mediaType, otherMediaTypes = [], fileName } = definition;

  return {
    kind: "download",
    method,
    path,
    shape: "file",
    input: z.object(input),
    output: z.string(),
    queueable: false,
    mediaType,
    mediaTypes: [mediaType, ...otherMediaTypes],
    fileName,
  };
}

/**
 * Parses what a request carried into what a handler receives, or throws a `ZodError`. Pass `{ params, query, body }` as
 * they arrived; parts the endpoint does not have are ignored.
 *
 * Use this and the two functions below in code that works for any endpoint: there, `endpoint.input.parse(...)` and
 * `endpoint.output.parse(...)` lose the endpoint's own types.
 */
export function parseInput<TEndpoint extends Endpoint, TReceived>(
  endpoint: TEndpoint,
  received: TReceived,
): EndpointRequestInput<TEndpoint> {
  return z.parse<TEndpoint["input"]>(endpoint.input, received);
}

/**
 * Parses the JSON of a successful response, or of one stream event, into what the caller receives. Throws a `ZodError`
 * when it does not match the contract. A failed response is an `ErrorEnvelopeSchema` instead.
 */
export function parseOutput<TEndpoint extends Endpoint, TReceived>(
  endpoint: TEndpoint,
  received: TReceived,
): EndpointOutput<TEndpoint> {
  return z.parse<TEndpoint["output"]>(endpoint.output, received);
}

/**
 * Turns what a handler returned into the JSON to send: the success envelope, or a bare stream event. Fields that the
 * contract does not name are dropped, and a value that does not match it throws a `ZodError`.
 */
export function encodeOutput<TEndpoint extends Endpoint>(
  endpoint: TEndpoint,
  value: EndpointOutput<TEndpoint>,
): EndpointWireOutput<TEndpoint> {
  return z.encode<TEndpoint["output"]>(endpoint.output, value);
}

/** Every endpoint of a contract in one list, for code that searches them, such as the web proxy. */
export function listEndpoints(tree: ContractTree): Endpoint[] {
  return Object.values(tree).flatMap((resource): Endpoint[] => Object.values(resource));
}
