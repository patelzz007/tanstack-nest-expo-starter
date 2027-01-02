import {
  BATCH_CALL_TIMEOUT_MS,
  type BatchCall,
  batchEndpoint,
  type BatchResult,
  type Endpoint,
  type EndpointOutput,
  type EndpointRequest,
  ErrorEnvelopeSchema,
  IDEMPOTENCY_KEY_HEADER,
  isReadMethod,
  type JsonValue,
  parseOutput,
  ResponseEnvelopeSchema,
} from "@repo/contracts";

import type { FetchFunction, FetchInit, FetchResponse, HeadersFunction } from "../ports.js";
import {
  cancelled,
  rejected,
  rejectedWithoutEnvelope,
  type RequestError,
  toError,
  undelivered,
  unreadable,
} from "../request-error.js";
import { linkSignals } from "./signals.js";

export interface HttpConfig {
  /** Where the contract's paths start: `/api` in a browser, the API's own address on a server or a phone. */
  readonly baseUrl: string;
  readonly fetch: FetchFunction;
  readonly headers: HeadersFunction;
  /** How long a call may take, and longer for a batch of changes. Streams and uploads have no limit. */
  readonly timeoutMs: number;
}

/** A complete response, before the endpoint's schema has looked at it. An unreadable body is undefined. */
export interface Answer {
  readonly status: number;
  readonly body: JsonValue | undefined;
}

export interface CallToSend {
  readonly request: EndpointRequest;
  readonly idempotencyKey: string | undefined;
  readonly signal: AbortSignal;
}

const JSON_TYPE = "application/json";
const FIRST_OK_STATUS = 200;
const LAST_OK_STATUS = 299;

/** Reads JSON, or nothing when the text is something else, such as a proxy's HTML page. */
function readJson(text: string): JsonValue | undefined {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The header that marks repeated requests as one change, for the calls that have a key. */
function keyHeader(key: string | undefined): Record<string, string> {
  return key === undefined ? {} : { [IDEMPOTENCY_KEY_HEADER]: key };
}

/** The error an answer stands for, or nothing when it is a success. */
function readFailure({ status, body }: Answer): RequestError | undefined {
  const failure = ErrorEnvelopeSchema.safeParse(body);
  if (failure.success) return rejected(status, failure.data.error);

  return status < FIRST_OK_STATUS || status > LAST_OK_STATUS ? rejectedWithoutEnvelope(status) : undefined;
}

/** Turns a response into what the caller of an endpoint receives, or throws a `RequestError`. */
export function readAnswer<TEndpoint extends Endpoint>(endpoint: TEndpoint, answer: Answer): EndpointOutput<TEndpoint> {
  const failure = readFailure(answer);
  if (failure !== undefined) throw failure;

  try {
    return parseOutput(endpoint, answer.body);
  } catch (error) {
    const cause = toError(error);
    // Without our envelope it came from something in between, such as the sign-in page of a hotel's network.
    throw ResponseEnvelopeSchema.safeParse(answer.body).success ? unreadable(answer.status, cause) : undelivered(cause);
  }
}

/** How much longer than one call a batch may take. The API runs its calls together, unless one of them is a change. */
function extraTime(calls: readonly BatchCall[]): number {
  return calls.every(({ method }): boolean => isReadMethod(method)) ? 0 : (calls.length - 1) * BATCH_CALL_TIMEOUT_MS;
}

/** A file as it arrived: its bytes, and the media type and name its headers gave, if any. */
export interface DownloadedBody {
  readonly bytes: Uint8Array;
  readonly mediaType: string | null;
  readonly fileName: string | null;
}

/** The name `filename="…"` in a `content-disposition` header. */
const FILE_NAME = /filename="([^"]+)"/u;

/** The media type of an answer, without its parameters (`text/csv; charset=utf-8` is `text/csv`), or `null`. */
function mediaTypeOf(response: FetchResponse): string | null {
  const type = response.headers.get("content-type")?.split(";").at(0)?.trim() ?? "";
  return type === "" ? null : type;
}

/** The name an answer says to save it under, or `null`. */
function fileNameOf(response: FetchResponse): string | null {
  return FILE_NAME.exec(response.headers.get("content-disposition") ?? "")?.at(1) ?? null;
}

/** Sends requests over HTTP. It knows about headers, time limits and lost connections, and nothing about endpoints. */
export class HttpTransport {
  private readonly baseUrl: string;

  public constructor(private readonly config: HttpConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
  }

  /** Sends one call and waits for the whole answer. */
  public async send({ request, idempotencyKey, signal }: CallToSend): Promise<Answer> {
    const headers: Record<string, string> = {
      ...(request.body === undefined ? {} : { "content-type": JSON_TYPE }),
      ...keyHeader(idempotencyKey),
    };
    const body = request.body === undefined ? {} : { body: JSON.stringify(request.body) };

    return this.withTimeLimit(signal, this.config.timeoutMs, (limited): Promise<Answer> =>
      this.exchange(request.path, { method: request.method, headers, ...body, signal: limited }),
    );
  }

  /** Sends several calls as one request. The results are in the order of the calls. */
  public async sendBatch(calls: readonly BatchCall[], signal: AbortSignal): Promise<BatchResult[]> {
    const { method, path } = batchEndpoint;
    const body = JSON.stringify({ calls });
    const answer = await this.withTimeLimit(signal, this.config.timeoutMs + extraTime(calls), (limited): Promise<Answer> =>
      this.exchange(path, { method, headers: { "content-type": JSON_TYPE }, body, signal: limited }),
    );

    return readAnswer(batchEndpoint, answer);
  }

  /** Sends a form. It has no time limit, because the size of the file and the connection decide how long it takes. */
  public async sendForm({ request, idempotencyKey, signal }: CallToSend, body: FormData): Promise<Answer> {
    // No content type: `fetch` writes it, with the boundary that separates the form's parts.
    return this.exchange(request.path, { method: request.method, headers: keyHeader(idempotencyKey), body, signal });
  }

  /**
   * Asks for a file and reads its bytes: an export, written by the server as it reads. It has no time limit, as a form
   * has not, because the size of the file decides how long it takes. A failure is the JSON error envelope.
   */
  public async download({ request, signal }: CallToSend, mediaTypes: readonly string[]): Promise<DownloadedBody> {
    const body = request.body === undefined ? {} : { body: JSON.stringify(request.body) };
    const headers: Record<string, string> = {
      accept: [...mediaTypes, JSON_TYPE].join(", "),
      ...(request.body === undefined ? {} : { "content-type": JSON_TYPE }),
    };
    const response = await this.open(request.path, { method: request.method, headers, ...body, signal });
    const failure = response.ok ? undefined : readFailure(await this.readBody(response, signal));
    if (failure !== undefined) throw failure;
    try {
      const bytes = new Uint8Array(await response.arrayBuffer());
      return { bytes, mediaType: mediaTypeOf(response), fileName: fileNameOf(response) };
    } catch (error) {
      throw signal.aborted ? cancelled() : undelivered(toError(error));
    }
  }

  /** Opens a stream and hands over its body, which has only begun to arrive. */
  public async openStream(path: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
    const response = await this.open(path, { method: "GET", headers: { accept: "text/event-stream" }, signal });
    const { body, ok } = response;
    if (ok && body) return body;

    const answer = await this.readBody(response, signal);
    throw readFailure(answer) ?? unreadable(answer.status, new Error("This `fetch` cannot stream a response"));
  }

  /** Starts a request and hands over the response before its body has arrived. */
  private async open(path: string, init: Omit<FetchInit, "redirect">): Promise<FetchResponse> {
    const { fetch, headers } = this.config;

    try {
      // Inside the `try`, so that a header that cannot be made fails the call with our own error too.
      const shared = await headers();
      return await fetch(this.baseUrl + path, {
        ...init,
        headers: { accept: JSON_TYPE, ...shared, ...init.headers },
        redirect: "error",
      });
    } catch (error) {
      throw init.signal.aborted ? cancelled() : undelivered(toError(error));
    }
  }

  /** Sends a request and reads the whole answer. */
  private async exchange(path: string, init: Omit<FetchInit, "redirect">): Promise<Answer> {
    return this.readBody(await this.open(path, init), init.signal);
  }

  /** Reads the rest of a response. Losing the connection halfway counts as no answer. */
  private async readBody(response: FetchResponse, signal: AbortSignal): Promise<Answer> {
    try {
      return { status: response.status, body: readJson(await response.text()) };
    } catch (error) {
      throw signal.aborted ? cancelled() : undelivered(toError(error));
    }
  }

  /** Gives up on work that takes too long, so that a dead connection cannot hold up the changes that wait behind it. */
  private async withTimeLimit<TResult>(
    source: AbortSignal,
    limitMs: number,
    work: (signal: AbortSignal) => Promise<TResult>,
  ): Promise<TResult> {
    const link = linkSignals([source]);
    const timer = setTimeout(link.abort, limitMs);

    try {
      return await work(link.signal);
    } catch (error) {
      // The limit is ours, not the caller's: to the caller the server did not answer.
      throw link.signal.aborted && !source.aborted ? undelivered(toError(error)) : error;
    } finally {
      clearTimeout(timer);
      link.release();
    }
  }
}
