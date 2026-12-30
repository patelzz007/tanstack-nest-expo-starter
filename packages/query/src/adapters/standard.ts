// The adapters of a browser and of a server render. Both have the web platform's `fetch` and `crypto`, so one set serves
// both. A phone passes its own from `apps/mobile/src/runtime`: Hermes has no `crypto.randomUUID`, and React Native's
// `fetch` cannot stream a response.
//
// Connectivity and focus need no adapter here: TanStack Query's managers already follow the browser's `online` and
// `visibilitychange` events, and do nothing on a server.
import type { ApiClientConfig, ClientPorts } from "../client-parts.js";
import type { CreateId, FetchFunction, HeadersFunction } from "../ports.js";

/** The global `fetch`. Called as a plain function: a browser's `fetch` refuses to run as a method of another object. */
export const standardFetch: FetchFunction = (url, init): ReturnType<FetchFunction> => fetch(url, init);

/** `crypto.randomUUID`, which a browser has only over HTTPS or on localhost. */
export const randomId: CreateId = (): string => crypto.randomUUID();

/** No headers of its own. A browser's calls go through the proxy, and a server render that needs a key passes its own. */
export const noHeaders: HeadersFunction = (): Record<string, string> => ({});

/** Gives every port that the app left open its standard adapter. */
export function withStandardAdapters<TConfig extends ApiClientConfig>(config: TConfig): TConfig & ClientPorts {
  return {
    ...config,
    fetch: config.fetch ?? standardFetch,
    headers: config.headers ?? noHeaders,
    createId: config.createId ?? randomId,
  };
}
