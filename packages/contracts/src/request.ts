import { z } from "zod";

import type { Endpoint, EndpointInput } from "./endpoint.js";
import type { HttpMethod } from "./method.js";
import { fillPath } from "./path.js";

export type JsonValue = z.core.util.JSONType;

/** A request, ready to send. `path` holds the filled-in parameters and the query string. */
export interface EndpointRequest {
  readonly method: HttpMethod;
  readonly path: string;
  /** Absent when the endpoint has no body. */
  readonly body?: JsonValue;
}

/** Any endpoint's input as JSON. Values in a path or a query string are plain ones, because both are text. */
const WireInputSchema = z.object({
  params: z.record(z.string(), z.coerce.string()).default({}),
  query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  body: z.json().optional(),
});

/** Writes a query string, with its question mark, or nothing when there are no values. */
function queryString(query: Readonly<Record<string, string | number | boolean>>): string {
  const pairs = Object.entries(query).map(([name, value]): string => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`);

  return pairs.length === 0 ? "" : `?${pairs.join("&")}`;
}

/**
 * Turns a call's input into the request to send. The input is parsed first, so a bad value throws a `ZodError` before
 * anything is sent, and defaults are written out. `input` may be left out when every part of it is optional.
 *
 * `cursor` replaces `query.cursor`: an infinite query keeps one input and asks for each page with the cursor of the
 * page before it.
 */
export function toRequest<TEndpoint extends Endpoint>(
  endpoint: TEndpoint,
  input?: EndpointInput<TEndpoint>,
  cursor?: string,
): EndpointRequest {
  const parsed = endpoint.input.parse(input ?? {});
  // Through JSON text, because that is what drops the fields whose value is undefined.
  const { params, query, body } = WireInputSchema.parse(JSON.parse(JSON.stringify(parsed)));
  const path = fillPath(endpoint.path, params) + queryString(cursor === undefined ? query : { ...query, cursor });

  return { method: endpoint.method, path, ...(body === undefined ? {} : { body }) };
}
