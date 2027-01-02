import {
  type ApiRefusal,
  batchEndpoint,
  BatchCallSchema,
  encodeOutput,
  type Endpoint,
  type EndpointOutput,
  ERROR_STATUS,
  type ErrorCode,
  IDEMPOTENCY_KEY_HEADER,
  type JsonValue,
  ResponseEnvelopeSchema,
} from "@repo/contracts";
import { z } from "zod";

import type { FetchInit, FetchResponse } from "../src/ports.js";

/** One call as the API sees it, whether it came alone or in a batch. */
export interface ReceivedCall {
  readonly method: string;
  readonly path: string;
  readonly key: string | undefined;
  readonly body: JsonValue | undefined;
}

/** One HTTP request as it was sent. */
export interface ReceivedRequest extends ReceivedCall {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly signal: AbortSignal;
  readonly redirect: FetchInit["redirect"];
}

export type Handler = (call: ReceivedCall) => Response | Promise<Response>;

const BASE_URL = "https://api.test";
const BatchBodySchema = z.object({ calls: z.array(BatchCallSchema) });

/** The response of an endpoint that succeeds, exactly as the contract writes it. */
export function success<TEndpoint extends Endpoint>(endpoint: TEndpoint, value: EndpointOutput<TEndpoint>): Response {
  return Response.json(encodeOutput(endpoint, value));
}

/** The response of an endpoint that refuses. */
export function failure(
  code: ErrorCode,
  message = "Refused",
  fieldErrors: Record<string, string[]> = {},
  refusal: ApiRefusal | null = null,
): Response {
  return Response.json(
    { success: false, error: { code, message, fieldErrors, requestId: "request-1", ...(refusal === null ? {} : { refusal }) } },
    { status: ERROR_STATUS[code] },
  );
}

/** A promise that is settled from outside, for a response that has to wait. */
export interface Held<TValue> {
  readonly promise: Promise<TValue>;
  readonly resolve: (value: TValue) => void;
  readonly reject: (error: Error) => void;
}

/** Makes a promise that is settled from outside. */
export function hold<TValue>(): Held<TValue> {
  let settle: Omit<Held<TValue>, "promise"> = { resolve: (): void => undefined, reject: (): void => undefined };
  const promise = new Promise<TValue>((resolve, reject): void => {
    settle = { resolve, reject };
  });
  return { promise, ...settle };
}

/**
 * Stands in for the API behind `fetch`. It answers batches the way the API does, and like a real `fetch` it rejects
 * when the signal aborts or the network is gone.
 */
export class FakeApi {
  /** Every HTTP request, so that a batch counts once. */
  public readonly requests: ReceivedRequest[] = [];
  /** Every call, so that a batch counts for each call in it. */
  public readonly calls: ReceivedCall[] = [];
  /** False makes every request fail as it does without a connection. */
  public reachable = true;

  public constructor(public handler: Handler) {}

  /** The `fetch` to give to a client. */
  public readonly fetch = async (url: string, init: FetchInit): Promise<FetchResponse> => {
    const { method, headers, signal, redirect } = init;
    const path = url.replace(BASE_URL, "");
    const text = z.string().safeParse(init.body);
    const body: JsonValue | undefined = text.success ? JSON.parse(text.data) : undefined;
    const call = { method, path, key: headers[IDEMPOTENCY_KEY_HEADER], body };
    this.requests.push({ ...call, url, headers, signal, redirect });
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    if (!this.reachable) throw new TypeError("Network request failed");

    const aborted = hold<Response>();
    signal.addEventListener("abort", (): void => aborted.reject(new DOMException("Aborted", "AbortError")));
    return Promise.race([this.answer(call), aborted.promise]);
  };

  /** The paths of all calls with their method, in order. */
  public get log(): string[] {
    return this.calls.map(({ method, path }): string => `${method} ${path}`);
  }

  /** Answers one request, which may be a batch. */
  private async answer(call: ReceivedCall): Promise<Response> {
    if (call.path !== batchEndpoint.path) {
      this.calls.push(call);
      return this.handler(call);
    }

    const { calls } = BatchBodySchema.parse(call.body);
    const results = await Promise.all(
      calls.map(async ({ method, path, body, idempotencyKey }) => {
        const response = await this.answer({ method, path, body, key: idempotencyKey });
        return { status: response.status, body: ResponseEnvelopeSchema.parse(await response.json()) };
      }),
    );
    return success(batchEndpoint, results);
  }
}

/** The configuration every test client starts from. */
export function clientConfig(api: FakeApi): { baseUrl: string; fetch: FakeApi["fetch"]; onChangeFailed: () => void } {
  return { baseUrl: BASE_URL, fetch: api.fetch, onChangeFailed: (): void => undefined };
}
