import { randomUUID } from "node:crypto";
import type { Server } from "node:http";

import { Inject, Injectable, Logger } from "@nestjs/common";
import { type AbstractHttpAdapter, HttpAdapterHost } from "@nestjs/core";
import {
  BATCH_CALL_TIMEOUT_MS,
  type BatchCall,
  type BatchResult,
  contract,
  type Endpoint,
  ERROR_STATUS,
  type ErrorCode,
  fillPath,
  IDEMPOTENCY_KEY_HEADER,
  isReadMethod,
  listEndpoints,
  matchEndpoint,
  ResponseEnvelopeSchema,
} from "@repo/contracts";
import { z } from "zod";

import { ApiException } from "../errors/api-exception.js";
import { toErrorEnvelope } from "../errors/error-envelope.js";

/** The headers of a batch that its calls inherit. Everything else about a call is in the call itself. */
export const FORWARDED_HEADERS: readonly string[] = ["authorization"];

const ENDPOINTS: readonly Endpoint[] = listEndpoints(contract);
const ServerAddressSchema = z.object({ port: z.number().int().positive() });

/** A call that is safe to send: its path was built from the contract, not copied from the batch. */
interface Target {
  readonly endpoint: Endpoint;
  readonly path: string;
}

/**
 * Finds the endpoint of a call, or returns undefined when a batch may not contain it.
 *
 * The path is matched again after it was rebuilt, in lower case. Express ignores case, so `GET /todos/Changes` looks
 * like a todo to the contract but would open the stream, as would `GET /todos/%63hanges` once it is decoded.
 */
export function resolveCall({ method, path }: Pick<BatchCall, "method" | "path">): Target | undefined {
  const queryStart = path.indexOf("?");
  const pathname = queryStart === -1 ? path : path.slice(0, queryStart);
  const match = matchEndpoint(ENDPOINTS, method, pathname);
  if (match === undefined || match.endpoint.kind !== "http") return undefined;

  const target = fillPath(match.endpoint.path, match.params);
  if (matchEndpoint(ENDPOINTS, method, target.toLowerCase())?.endpoint !== match.endpoint) return undefined;

  const query = new URLSearchParams(queryStart === -1 ? "" : path.slice(queryStart)).toString();
  return { endpoint: match.endpoint, path: query === "" ? target : `${target}?${query}` };
}

/** The result of a call that got no response of its own. */
function failedCall(code: ErrorCode, message: string, requestId: string): BatchResult {
  return { status: ERROR_STATUS[code], body: toErrorEnvelope(new ApiException(code, message), requestId) };
}

/**
 * Sends the calls of a batch to this same server, so that each one goes through the routing, validation, idempotency
 * and error handling it would get alone. The address is always the loopback interface and the port this server listens
 * on: a `Host` header must not decide where the server sends requests.
 */
@Injectable()
export class BatchDispatcher {
  private readonly logger = new Logger(BatchDispatcher.name);

  public constructor(@Inject(HttpAdapterHost) private readonly host: HttpAdapterHost<AbstractHttpAdapter<Server>>) {}

  /**
   * Runs every call and returns the results in the same order. Reads run together. If anything is written the calls run
   * one after another, so that a change and a later change to the same record happen in the order they were made.
   */
  public async run(calls: readonly BatchCall[], headers: Readonly<Record<string, string>>): Promise<BatchResult[]> {
    if (calls.every(({ method }): boolean => isReadMethod(method))) {
      return Promise.all(calls.map((call): Promise<BatchResult> => this.send(call, headers)));
    }

    const results: BatchResult[] = [];
    for (const call of calls) results.push(await this.send(call, headers));
    return results;
  }

  /** Sends one call. It never throws, because one failed call must not fail the others. */
  private async send(call: BatchCall, inherited: Readonly<Record<string, string>>): Promise<BatchResult> {
    const { method, body, idempotencyKey } = call;
    let target: Target | undefined;

    try {
      target = resolveCall(call);
      if (target === undefined) return failedCall("NOT_FOUND", "Not found", randomUUID());

      const hasBody = body !== undefined && target.endpoint.input.shape.body !== undefined;
      const response = await fetch(`http://127.0.0.1:${this.port()}${target.path}`, {
        method,
        headers: {
          ...inherited,
          ...(hasBody ? { "content-type": "application/json" } : {}),
          ...(idempotencyKey === undefined ? {} : { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey }),
        },
        ...(hasBody ? { body: JSON.stringify(body) } : {}),
        redirect: "error",
        signal: AbortSignal.timeout(BATCH_CALL_TIMEOUT_MS),
      });

      return { status: response.status, body: ResponseEnvelopeSchema.parse(await response.json()) };
    } catch (error) {
      const requestId = randomUUID();
      this.logger.error({ requestId, method, path: target?.endpoint.path, error });
      return failedCall("SERVICE_UNAVAILABLE", "The service is not available. Try again later", requestId);
    }
  }

  /** The port this server listens on, asked for each time because it is not known before the server has started. */
  private port(): number {
    return ServerAddressSchema.parse(this.host.httpAdapter.getHttpServer().address()).port;
  }
}
