// The ports of this package: everything its core needs from the platform it runs on, in the form the core asks for it.
// The core (the calls, the cache, the offline queue and the streams) imports only these. Each platform passes its
// adapters where a client is made:
//
// - A browser and a server render: `adapters/standard.ts` fills in what an app leaves out.
// - A phone: the app's `src/runtime` passes React Native's, because this package imports nothing from React Native.
//
// Two things are deliberately not ports. Time is TanStack Query's own `Date.now`, because the cache stamps its data with
// it and every comparison here is against those stamps. The router is an adapter that uses the core (`router/`): the
// core never calls a router, so it needs no port for one.
import type { MutationKey } from "@tanstack/react-query";

import type { RequestError } from "./request-error.js";

/** What this package needs from a response. The browser's, Node's and Expo's all have it. */
export interface FetchResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  readonly body: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface FetchInit {
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body?: string | FormData;
  readonly signal: AbortSignal;
  /** The API never redirects. Following a redirect would hand our headers, such as a key, to whoever it leads to. */
  readonly redirect: "error";
}

/** The transport: the global `fetch`, or Expo's. */
export type FetchFunction = (url: string, init: FetchInit) => Promise<FetchResponse>;

/** Headers for every request, asked for each time so that a new session is picked up. */
export type HeadersFunction = () => Record<string, string> | Promise<Record<string, string>>;

/** Makes a UUID, for an idempotency key or a record that the client names itself. */
export type CreateId = () => string;

/** A file to send. A browser's `File` is one, and so is the `File` of expo-file-system. */
export interface UploadFile extends Blob {
  readonly name: string;
}

/** Where a phone keeps the cache and the waiting changes. AsyncStorage fits as it is. */
export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/**
 * Reports something that is either so or not, such as whether the device is online or the app in the foreground. It
 * must report the current state too, soon after the subscription.
 */
export interface StateAdapter {
  /** Returns the function that ends the subscription. */
  subscribe(listener: (state: boolean) => void): () => void;
}

/** A change that failed, for the app to report. */
export interface ChangeFailure {
  readonly error: RequestError;
  /** Which change it was, such as `["todos", "update"]`. */
  readonly mutationKey: MutationKey | undefined;
}

/** Tells the user that a change failed, usually with a toast. */
export type ChangeFailureNotifier = (failure: ChangeFailure) => void;

/** Told when the storage fails, because from then on changes may not survive a restart. */
export type StorageFailureNotifier = (error: Error) => void;
