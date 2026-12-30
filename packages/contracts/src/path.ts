import type { Endpoint, RoutePath } from "./endpoint.js";

export type PathParams = Readonly<Record<string, string>>;

/** The endpoint a request path belongs to, with the decoded values of its variable parts. */
export interface EndpointMatch<TEndpoint extends Endpoint> {
  readonly endpoint: TEndpoint;
  readonly params: PathParams;
}

/** A value that cannot stand in a path. Reaching this is a mistake in the calling code or a hostile value. */
export class PathParameterError extends Error {
  public override readonly name = "PathParameterError";

  public constructor(
    public readonly path: RoutePath,
    public readonly parameter: string,
  ) {
    super(`Path ${path} needs a usable value for "${parameter}"`);
  }
}

/** The name after the colon of a variable part, or undefined for a fixed part. */
function parameterName(segment: string): string | undefined {
  return segment.startsWith(":") ? segment.slice(1) : undefined;
}

/** Half of a letter that takes two units. With the `u` flag a whole letter does not match. */
const HALF_LETTER = /[\uD800-\uDFFF]/u;

/**
 * Whether a value may fill a variable part. URL parsers resolve `.` and `..` even when they are percent-encoded, so
 * either would lead to a different endpoint. Half a letter cannot be percent-encoded at all.
 */
function isUsable(value: string | undefined): value is string {
  return value !== undefined && value !== "" && value !== "." && value !== ".." && !HALF_LETTER.test(value);
}

/** Decodes one part of a request path, or returns undefined when its percent-encoding is broken. */
function decodeSegment(segment: string): string | undefined {
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
}

/** Puts values into the variable parts of a path: `/todos/:id` becomes `/todos/42`. Values are percent-encoded. */
export function fillPath(path: RoutePath, params: PathParams): string {
  return path
    .split("/")
    .map((segment): string => {
      const name = parameterName(segment);
      if (name === undefined) return segment;

      const value = params[name];
      if (!isUsable(value)) throw new PathParameterError(path, name);
      return encodeURIComponent(value);
    })
    .join("/");
}

/** Reads the variable parts of a request path, or returns undefined when it does not have the form of `path`. */
function readParams(path: RoutePath, pathname: string): PathParams | undefined {
  const expected = path.split("/");
  const actual = pathname.split("/");
  if (expected.length !== actual.length) return undefined;

  const params = new Map<string, string>();
  for (const [index, segment] of expected.entries()) {
    const name = parameterName(segment);
    const received = actual[index];
    if (name === undefined) {
      if (received !== segment) return undefined;
      continue;
    }

    const value = decodeSegment(received);
    if (!isUsable(value)) return undefined;
    params.set(name, value);
  }

  return Object.fromEntries(params);
}

/**
 * Finds the endpoint a request is for, so that only known requests are forwarded. A path without variable parts wins
 * over one with them: `GET /todos/changes` is the stream, not the todo called "changes".
 *
 * `pathname` is without the query string. To forward a match, rebuild the path with `fillPath` instead of passing on
 * the text that was received.
 */
export function matchEndpoint<TEndpoint extends Endpoint>(
  endpoints: readonly TEndpoint[],
  method: string,
  pathname: string,
): EndpointMatch<TEndpoint> | undefined {
  let best: EndpointMatch<TEndpoint> | undefined;

  for (const endpoint of endpoints) {
    if (endpoint.method !== method) continue;

    const params = readParams(endpoint.path, pathname);
    if (params === undefined) continue;
    if (best === undefined || Object.keys(params).length < Object.keys(best.params).length) best = { endpoint, params };
  }

  return best;
}
