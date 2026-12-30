import type { CallHandler, ExecutionContext, MessageEvent, NestInterceptor } from "@nestjs/common";
import {
  encodeOutput,
  type EndpointOutput,
  STREAM_PING_EVENT,
  STREAM_PING_INTERVAL_MS,
  type StreamEndpoint,
} from "@repo/contracts";
import { defer, endWith, finalize, interval, map, merge, type Observable, takeWhile } from "rxjs";

import { ApiException } from "../errors/api-exception.js";

/** How many clients one stream serves at a time. Each holds a connection and a timer. */
const MAX_STREAM_CLIENTS = 500;

const PING: MessageEvent = { type: STREAM_PING_EVENT, data: "" };
/** Marks the end of the handler's events, because the pings beside them never end by themselves. */
const END: MessageEvent = {};

/**
 * Turns the events a handler emits into Server-Sent Events, with a ping whenever the interval passes so that proxies
 * keep a quiet stream open. When the client goes away Nest unsubscribes, which stops the ping and the handler's source.
 */
export class StreamInterceptor<TEndpoint extends StreamEndpoint> implements NestInterceptor<
  EndpointOutput<TEndpoint>,
  MessageEvent
> {
  private clients = 0;

  public constructor(
    private readonly endpoint: TEndpoint,
    private readonly maxClients: number = MAX_STREAM_CLIENTS,
  ) {}

  /** Opens the stream, or refuses it with a normal error response while the stream is full. */
  public intercept(_context: ExecutionContext, next: CallHandler<EndpointOutput<TEndpoint>>): Observable<MessageEvent> {
    return defer((): Observable<MessageEvent> => {
      if (this.clients >= this.maxClients)
        throw new ApiException("SERVICE_UNAVAILABLE", "Too many open streams. Try again later");
      this.clients += 1;

      const events = next.handle().pipe(
        map((event): MessageEvent => ({ data: JSON.stringify(encodeOutput(this.endpoint, event)) })),
        endWith(END),
      );
      const pings = interval(STREAM_PING_INTERVAL_MS).pipe(map((): MessageEvent => PING));

      return merge(events, pings).pipe(
        takeWhile((event): boolean => event !== END),
        finalize((): void => {
          this.clients -= 1;
        }),
      );
    });
  }
}
