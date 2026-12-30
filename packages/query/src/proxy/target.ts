import { type Endpoint, fillPath, matchEndpoint } from "@repo/contracts";

/** A request that is safe to forward: its path was built from the contract, not copied from the browser. */
export interface Target {
  readonly endpoint: Endpoint;
  /** The path on the API, with the query string. */
  readonly path: string;
}

/**
 * Finds which of these endpoints a request is for, or returns undefined when it must not be forwarded.
 *
 * The rebuilt path is matched again in lower case. Express ignores case, so `GET /todos/Changes` looks like a todo to
 * the contract but would open the stream, as would `GET /todos/%63hanges` once it is decoded.
 */
export function resolveTarget(
  endpoints: readonly Endpoint[],
  method: string,
  pathname: string,
  query: URLSearchParams,
): Target | undefined {
  const match = matchEndpoint(endpoints, method, pathname);
  if (match === undefined) return undefined;

  const path = fillPath(match.endpoint.path, match.params);
  if (matchEndpoint(endpoints, method, path.toLowerCase())?.endpoint !== match.endpoint) return undefined;

  return { endpoint: match.endpoint, path: query.size === 0 ? path : `${path}?${query.toString()}` };
}
