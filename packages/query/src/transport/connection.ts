import {
  contract,
  type DownloadEndpoint,
  type EndpointInput,
  type EndpointOutput,
  type EndpointRequest,
  fileInfoSchema,
  type HttpEndpoint,
  listEndpoints,
  type StreamEndpoint,
  toRequest,
  UPLOAD_FIELD,
  type UploadEndpoint,
  type Endpoint,
} from "@repo/contracts";
import { defer, fromEvent, map, merge, type Observable } from "rxjs";
import { z } from "zod";

import type { UploadFile } from "../ports.js";
import { cancelled, invalid, toError, undelivered } from "../request-error.js";
import { Batcher } from "./batcher.js";
import { type ConnectionSignal, openEventStream } from "./event-stream.js";
import { type CallToSend, type DownloadedBody, type HttpConfig, HttpTransport, readAnswer } from "./http.js";
import { linkSignals } from "./signals.js";

/** What a batch may hold. The API runs only calls of the public contract from a batch, so any other has to go alone. */
const BATCHABLE: ReadonlySet<Endpoint> = new Set(listEndpoints(contract));

export interface SendOptions {
  readonly signal?: AbortSignal | undefined;
  /** Whether the call may share a request with others made at the same moment. On unless it is false. */
  readonly batch?: boolean | undefined;
  readonly idempotencyKey?: string | undefined;
  /** The page to ask for, in place of the one in the input. */
  readonly cursor?: string | undefined;
}

/** Writes the request for a call. Input that does not match the contract fails here, before anything is sent. */
function buildRequest<TEndpoint extends Endpoint>(
  endpoint: TEndpoint,
  input: EndpointInput<TEndpoint> | undefined,
  cursor?: string,
): EndpointRequest {
  try {
    return toRequest(endpoint, input, cursor);
  } catch (error) {
    throw invalid(toError(error));
  }
}

/** Calls endpoints. It joins the contract to the transport, and ends everything at once when the user signs out. */
export class Connection {
  private readonly transport: HttpTransport;
  private readonly batcher: Batcher;
  private session = new AbortController();

  public constructor(config: HttpConfig) {
    this.transport = new HttpTransport(config);
    this.batcher = new Batcher(this.transport);
  }

  /** The signal of the current session. It aborts when the session ends. */
  public get sessionSignal(): AbortSignal {
    return this.session.signal;
  }

  /** Cancels every call that has not finished, so that none can act for the next user. */
  public endSession(): void {
    this.session.abort();
    this.session = new AbortController();
  }

  /** Calls an endpoint and returns its data. Every failure is a `RequestError`. */
  public async send<TEndpoint extends HttpEndpoint>(
    endpoint: TEndpoint,
    input: EndpointInput<TEndpoint> | undefined,
    { signal, batch = true, idempotencyKey, cursor }: SendOptions,
  ): Promise<EndpointOutput<TEndpoint>> {
    const request = buildRequest(endpoint, input, cursor);

    return this.follow(signal, async (followed): Promise<EndpointOutput<TEndpoint>> => {
      const call: CallToSend = { request, idempotencyKey, signal: followed };
      return readAnswer(endpoint, await (batch && BATCHABLE.has(endpoint) ? this.batcher.send(call) : this.transport.send(call)));
    });
  }

  /** Sends one file. The contract's limits are checked first, so that a file that is too big is not sent in vain. */
  public async upload<TEndpoint extends UploadEndpoint>(
    endpoint: TEndpoint,
    input: EndpointInput<TEndpoint> | undefined,
    file: UploadFile,
    { signal, idempotencyKey }: SendOptions,
  ): Promise<EndpointOutput<TEndpoint>> {
    const request = buildRequest(endpoint, input);
    const { name, type, size } = file;
    const checked = z
      .object({ [UPLOAD_FIELD]: fileInfoSchema(endpoint.file) })
      .safeParse({ [UPLOAD_FIELD]: { name, type, size } });
    if (!checked.success) throw invalid(checked.error);

    const form = new FormData();
    form.append(UPLOAD_FIELD, file, name);

    return this.follow(signal, async (followed): Promise<EndpointOutput<TEndpoint>> => {
      const call: CallToSend = { request, idempotencyKey, signal: followed };
      return readAnswer(endpoint, await this.transport.sendForm(call, form));
    });
  }

  /** Asks for a file and returns it as it arrived. Every failure is a `RequestError`. */
  public async download<TEndpoint extends DownloadEndpoint>(
    endpoint: TEndpoint,
    input: EndpointInput<TEndpoint> | undefined,
    { signal }: SendOptions,
  ): Promise<DownloadedBody> {
    const request = buildRequest(endpoint, input);
    return this.follow(signal, async (followed): Promise<DownloadedBody> =>
      this.transport.download({ request, idempotencyKey: undefined, signal: followed }, endpoint.mediaTypes),
    );
  }

  /**
   * Opens one connection to a stream. It fails when the connection does and when the session ends; `keepAlive` connects
   * again, then with the headers of the next session.
   */
  public open<TEndpoint extends StreamEndpoint>(
    endpoint: TEndpoint,
    input: EndpointInput<TEndpoint> | undefined,
  ): Observable<ConnectionSignal<EndpointOutput<TEndpoint>>> {
    return defer((): Observable<ConnectionSignal<EndpointOutput<TEndpoint>>> => {
      const { path } = buildRequest(endpoint, input);
      const sessionEnd = fromEvent(this.session.signal, "abort").pipe(
        map((): ConnectionSignal<EndpointOutput<TEndpoint>> => {
          throw undelivered(new Error("The session ended"));
        }),
      );
      return merge(openEventStream(this.transport, endpoint, path), sessionEnd);
    });
  }

  /** Runs a call that ends when its caller stops waiting or the session ends. */
  private async follow<TResult>(
    signal: AbortSignal | undefined,
    work: (signal: AbortSignal) => Promise<TResult>,
  ): Promise<TResult> {
    const link = linkSignals(signal === undefined ? [this.session.signal] : [this.session.signal, signal]);

    try {
      if (link.signal.aborted) throw cancelled();
      return await work(link.signal);
    } finally {
      link.release();
    }
  }
}
