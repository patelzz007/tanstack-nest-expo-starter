import type { EndpointOutput, StreamEndpoint } from "@repo/contracts";
import type { QueryKey } from "@tanstack/react-query";
import { defer, type Observable, tap } from "rxjs";

import type { RequestError } from "../request-error.js";
import type { CallArgs, EndpointName, Runtime } from "../runtime.js";
import { keepAlive, type StreamSignal } from "../transport/event-stream.js";

/** What a call of `subscriptionOptions` may set. */
export interface SubscriptionCallOptions<TEvent> {
  /** Receives each event. */
  readonly onData?: (event: TEvent) => void;
  /** Told when the server refuses the stream. A lost connection is not reported, because it is opened again. */
  readonly onError?: (error: RequestError) => void;
  /** False keeps the stream closed. */
  readonly enabled?: boolean;
}

/** What `subscriptionOptions` returns, for the hook. */
export interface SubscriptionOptions<TEvent> extends SubscriptionCallOptions<TEvent> {
  readonly subscriptionKey: QueryKey;
  /** Connects when it is subscribed to, and disconnects when it is not. */
  readonly signals: Observable<StreamSignal<TEvent>>;
}

/** The calls of a stream. */
export interface StreamCalls<TEndpoint extends StreamEndpoint> {
  readonly endpoint: TEndpoint;
  subscriptionOptions(
    ...args: CallArgs<TEndpoint, SubscriptionCallOptions<EndpointOutput<TEndpoint>>>
  ): SubscriptionOptions<EndpointOutput<TEndpoint>>;
}

/** Builds the calls of a stream. */
export function streamCalls<TEndpoint extends StreamEndpoint>(
  { connection, queryClient, streamsAllowed, outdatedKeys }: Runtime,
  name: EndpointName,
  endpoint: TEndpoint,
): StreamCalls<TEndpoint> {
  type Signal = StreamSignal<EndpointOutput<TEndpoint>>;
  /**
   * Whether events may have been sent that this client did not get. By client and not by subscription, because a screen
   * that opens the stream again finds what an earlier one left in the cache. False only until the first connection: what
   * is shown then was fetched for it a moment ago, and is not fetched twice.
   */
  let mayHaveMissed = false;

  /** Fetches again what is on screen and was fetched before this moment. The rest is fetched once it is used. */
  const refresh = (before: number): void => {
    for (const queryKey of outdatedKeys(name)) {
      void queryClient.invalidateQueries({ queryKey, predicate: ({ state }): boolean => state.dataUpdatedAt <= before });
    }
  };

  return {
    endpoint,
    subscriptionOptions: (...[input, options]): SubscriptionOptions<EndpointOutput<TEndpoint>> => ({
      ...options,
      subscriptionKey: [...name, "subscription", input ?? {}],
      signals: defer((): Observable<Signal> => {
        /** When the current attempt began, or 0 before the first. */
        let connectingSince = 0;

        return keepAlive(connection.open(endpoint, input), streamsAllowed).pipe(
          tap(({ type }): void => {
            if (type === "missed") refresh(Date.now());
            // A second attempt means that the first one failed.
            if (type === "paused" || (type === "connecting" && connectingSince > 0)) mayHaveMissed = true;
            if (type === "connecting") connectingSince = Date.now();
            if (type !== "open") return;

            if (mayHaveMissed) refresh(connectingSince);
            mayHaveMissed = true;
          }),
        );
      }),
    }),
  };
}
