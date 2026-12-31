import { type EndpointOutput, parseOutput, STREAM_PING_EVENT, type StreamEndpoint } from "@repo/contracts";
import { createParser, type EventSourceMessage } from "eventsource-parser";
import { defer, distinctUntilChanged, Observable, of, retry, startWith, switchMap, tap, throwError, timer } from "rxjs";

import { RequestError, toError, undelivered } from "../request-error.js";
import type { HttpTransport } from "./http.js";

/** What happens on one connection to a stream. */
export type ConnectionSignal<TEvent> =
  | { readonly type: "open" }
  | { readonly type: "event"; readonly event: TEvent }
  /** An event arrived that this version of the app cannot read, so something changed and nobody knows what. */
  | { readonly type: "missed" };

/** What happens on a stream that is kept alive over several connections. */
export type StreamSignal<TEvent> =
  | ConnectionSignal<TEvent>
  /** Not connected yet, or not any more. */
  | { readonly type: "connecting" }
  /** Closed on purpose, while the device is offline or the app is in the background. */
  | { readonly type: "paused" };

/** A stream that says nothing for this long is dead. The API sends a ping every 15 s, so three were lost. */
export const STREAM_SILENCE_MS = 45_000;
/** The most text of one event that is kept. A server that never ends an event must not fill the memory. */
const MAX_EVENT_LENGTH = 1_000_000;

const FIRST_RETRY_MS = 1000;
const LAST_RETRY_MS = 30_000;

/** Reads one message, or says that it could not be read. */
function readEvent<TEndpoint extends StreamEndpoint>(
  endpoint: TEndpoint,
  data: string,
): ConnectionSignal<EndpointOutput<TEndpoint>> {
  try {
    return { type: "event", event: parseOutput(endpoint, JSON.parse(data)) };
  } catch {
    return { type: "missed" };
  }
}

/** Passes on what arrives until the stream ends or `signal` aborts, and always gives the reader back. */
async function pump(body: ReadableStream<Uint8Array>, signal: AbortSignal, onText: (text: string) => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  /** Ends a read that waits for data. Not every `fetch` does so itself when its signal aborts. */
  const stop = (): void => void Promise.allSettled([reader.cancel()]);
  signal.addEventListener("abort", stop);
  // The subscriber may have left while the connection was being made.
  if (signal.aborted) stop();

  try {
    for (let chunk = await reader.read(); !chunk.done && !signal.aborted; chunk = await reader.read()) {
      onText(decoder.decode(chunk.value, { stream: true }));
    }
  } finally {
    stop();
  }
}

/**
 * One connection to a stream. It never completes: a server that closes the stream is an error, as is silence, because
 * in both cases the subscriber has to connect again. Unsubscribing aborts the request and stops the timer.
 */
export function openEventStream<TEndpoint extends StreamEndpoint>(
  transport: HttpTransport,
  endpoint: TEndpoint,
  path: string,
): Observable<ConnectionSignal<EndpointOutput<TEndpoint>>> {
  return new Observable((subscriber): (() => void) => {
    const controller = new AbortController();
    const { signal } = controller;
    let silence: ReturnType<typeof setTimeout> | undefined;

    /** Starts the wait for the next sign of life. */
    const restartSilence = (): void => {
      clearTimeout(silence);
      silence = setTimeout((): void => subscriber.error(undelivered(new Error("The stream went silent"))), STREAM_SILENCE_MS);
    };
    const parser = createParser({
      maxBufferSize: MAX_EVENT_LENGTH,
      onEvent: ({ event, data }: EventSourceMessage): void => {
        if (event !== STREAM_PING_EVENT) subscriber.next(readEvent(endpoint, data));
      },
    });

    /** Connects and reads until the connection ends, which is always a failure. */
    const read = async (): Promise<void> => {
      const body = await transport.openStream(path, signal);
      subscriber.next({ type: "open" });
      await pump(body, signal, (text): void => {
        restartSilence();
        parser.feed(text);
      });
      throw new Error("The server closed the stream");
    };

    restartSilence();
    read().catch((error): void => subscriber.error(error instanceof RequestError ? error : undelivered(toError(error))));

    return (): void => {
      clearTimeout(silence);
      controller.abort();
    };
  });
}

/** How long to wait before connecting again: twice as long each time, and never the same for two clients. */
function retryDelay(failures: number): number {
  const longest = Math.min(FIRST_RETRY_MS * 2 ** failures, LAST_RETRY_MS);
  // When the API restarts, every client loses its stream at once. The random part keeps them from returning at once.
  return longest / 2 + (Math.random() * longest) / 2;
}

/**
 * Keeps a stream connected: it connects again after a failure, and holds no connection while `allowed` is false. Only
 * an answer that will not change, such as a 403, ends it with an error.
 */
export function keepAlive<TEvent>(
  connection: Observable<ConnectionSignal<TEvent>>,
  allowed: Observable<boolean>,
): Observable<StreamSignal<TEvent>> {
  const connected = defer((): Observable<StreamSignal<TEvent>> => {
    let failures = 0;

    return connection.pipe(
      tap(({ type }): void => {
        if (type === "open") failures = 0;
      }),
      startWith<StreamSignal<TEvent>>({ type: "connecting" }),
      retry({
        delay: (error: RequestError): Observable<number> => {
          if (!error.retryable) return throwError((): RequestError => error);
          failures += 1;
          return timer(retryDelay(failures - 1));
        },
      }),
    );
  });

  return allowed.pipe(
    distinctUntilChanged(),
    switchMap((allow): Observable<StreamSignal<TEvent>> => (allow ? connected : of({ type: "paused" }))),
  );
}
