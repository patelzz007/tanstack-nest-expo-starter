import { hashKey } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";
import type { Subscription } from "rxjs";

import type { RequestError } from "../request-error.js";
import type { StreamSignal } from "../transport/event-stream.js";
import type { SubscriptionOptions } from "./stream-calls.js";

/** The state of a stream, for a sign that says whether the screen is live. */
export type SubscriptionStatus =
  /** Turned off with `enabled: false`. */
  | "disabled"
  /** Connecting, for the first time or again. */
  | "connecting"
  | "open"
  /** Closed while the device is offline or the app is in the background. */
  | "paused"
  /** The server refused the stream, and it is not tried again. */
  | "failed";

/** What `useSubscription` returns. */
export interface SubscriptionState {
  readonly status: SubscriptionStatus;
}

interface KnownStatus {
  /** The stream the status is about. */
  readonly streamId: string;
  readonly status: SubscriptionStatus;
}

/** What a signal says about the connection. An event says nothing new. */
function statusAfter<TEvent>(signal: StreamSignal<TEvent>, status: SubscriptionStatus): SubscriptionStatus {
  return signal.type === "event" || signal.type === "missed" ? status : signal.type;
}

/**
 * Listens to a stream while the component is mounted. Apps call it as `api.todos.changes.useSubscription({}, { onData })`.
 * It connects again only when the input changes, so `onData` may be a new function on every render.
 */
export function useSubscription<TEvent>(options: SubscriptionOptions<TEvent>): SubscriptionState {
  const { enabled = true, subscriptionKey } = options;
  const streamId = hashKey(subscriptionKey);
  const [known, setKnown] = useState<KnownStatus>({ streamId, status: "connecting" });

  const onSignal = useEffectEvent((source: string, signal: StreamSignal<TEvent>): void => {
    setKnown(({ status }): KnownStatus => ({ streamId: source, status: statusAfter(signal, status) }));
    if (signal.type === "event") options.onData?.(signal.event);
  });
  const onFailure = useEffectEvent((source: string, error: RequestError): void => {
    setKnown({ streamId: source, status: "failed" });
    options.onError?.(error);
  });
  /** Starts listening with the options of the latest render. */
  const listen = useEffectEvent((source: string): Subscription =>
    options.signals.subscribe({
      next: (signal): void => onSignal(source, signal),
      error: (error: RequestError): void => onFailure(source, error),
    }),
  );

  useEffect((): (() => void) | undefined => {
    if (!enabled) return undefined;

    const subscription = listen(streamId);
    return (): void => subscription.unsubscribe();
  }, [enabled, streamId]);

  if (!enabled) return { status: "disabled" };
  // Right after the input changed, what is known is about the stream before it.
  return { status: known.streamId === streamId ? known.status : "connecting" };
}
