import {
  batchEndpoint,
  contract,
  type ContractTree,
  ERROR_STATUS,
  type ErrorCode,
  type ErrorEnvelope,
  IDEMPOTENCY_KEY_HEADER,
  isReadMethod,
  listEndpoints,
} from "@repo/contracts";

import { isTrustedSource } from "./origin.js";
import { resolveTarget } from "./target.js";

/**
 * The headers that pass to the API. Cookies and `authorization` do not: who the visitor is, is for `authenticate` to
 * say. Neither does the key of the admin endpoints, which no browser may have. The length is there so that the API can refuse a body that is too big before it has read it.
 */
const REQUEST_HEADERS: readonly string[] = [
  "accept",
  "accept-language",
  "content-length",
  "content-type",
  IDEMPOTENCY_KEY_HEADER,
];

/**
 * The headers that pass to the browser. The length and encoding do not, because `fetch` has already unpacked the body.
 * `x-accel-buffering` keeps nginx from holding back a live stream.
 */
const RESPONSE_HEADERS: readonly string[] = ["cache-control", "content-type", "retry-after", "x-accel-buffering"];

/** What a proxy forwards unless it is told otherwise: the endpoints that anyone may call. */
const PUBLIC_CONTRACTS: readonly ContractTree[] = [contract];

export interface ProxyOptions {
  /** Where the proxy is mounted, such as `/api`. */
  readonly basePath: string;
  /** The API's own address, which the browser never learns. */
  readonly apiUrl: string;
  /** The address visitors use, for browsers that do not say where a change comes from. */
  readonly publicOrigin: string;
  /**
   * Which endpoints the browser may reach. Only those of the public contract unless given, so an app has to ask for the
   * admin endpoints by name: `[contract, adminContract]`. A batch is always forwarded, and can only hold public calls.
   */
  readonly contracts?: readonly ContractTree[];
  /**
   * The headers that tell the API who the visitor is. This is where authentication will read the session cookie and
   * return an `authorization` header. There is no sign-in yet; the admin app returns its `adminHeaders` here.
   */
  readonly authenticate?: (request: Request) => Record<string, string> | Promise<Record<string, string>>;
}

/** What `fetch` needs to send a body while it is still arriving. The DOM's own type does not know `duplex`. */
interface ForwardInit extends RequestInit {
  readonly duplex: "half";
}

/** Copies the headers that are on a list. */
function pickHeaders(source: Headers, names: readonly string[]): Headers {
  const picked = new Headers();
  for (const name of names) {
    const value = source.get(name);
    if (value !== null) picked.set(name, value);
  }
  return picked;
}

/** Sets a header. `fetch` refuses a malformed value with an error that quotes it, and a key must not end up in the log. */
function setHeader(headers: Headers, name: string, value: string): void {
  try {
    headers.set(name, value);
  } catch {
    throw new Error(`The value for the header "${name}" cannot be sent`);
  }
}

/** An answer of the proxy itself, in the form the API's errors have. */
function refuse(code: ErrorCode, message: string, requestId: string = crypto.randomUUID()): Response {
  const envelope: ErrorEnvelope = { success: false, error: { code, message, fieldErrors: {}, requestId } };
  return Response.json(envelope, { status: ERROR_STATUS[code] });
}

/**
 * Passes one request of the browser on to the API and returns its answer. The method stays what it is, bodies stream
 * in both directions, and the API's work is cancelled when the browser goes away. Anything that `contracts` does not name
 * is answered with a 404 and never reaches the API.
 */
export async function forwardToApi(request: Request, options: ProxyOptions): Promise<Response> {
  const { basePath, apiUrl, publicOrigin, contracts = PUBLIC_CONTRACTS, authenticate } = options;
  const { pathname, searchParams } = new URL(request.url);
  const isMounted = pathname.startsWith(`${basePath}/`);
  const endpoints = [...contracts.flatMap(listEndpoints), batchEndpoint];
  const target = isMounted ? resolveTarget(endpoints, request.method, pathname.slice(basePath.length), searchParams) : undefined;
  if (target === undefined) return refuse("NOT_FOUND", "Not found");

  const { method, path } = target.endpoint;
  if (!isReadMethod(method) && !isTrustedSource(request.headers, publicOrigin)) {
    return refuse("FORBIDDEN", "This change did not come from our own pages");
  }

  try {
    const headers = pickHeaders(request.headers, REQUEST_HEADERS);
    for (const [name, value] of Object.entries((await authenticate?.(request)) ?? {})) setHeader(headers, name, value);

    const init: ForwardInit = { method, headers, body: request.body, duplex: "half", redirect: "error", signal: request.signal };
    const response = await fetch(apiUrl.replace(/\/+$/, "") + target.path, init);
    return new Response(response.body, { status: response.status, headers: pickHeaders(response.headers, RESPONSE_HEADERS) });
  } catch (error) {
    const requestId = crypto.randomUUID();
    // A visitor who left is not a failure. Nobody reads the answer either, but there has to be one.
    if (!request.signal.aborted) console.error("The API could not be reached", { requestId, method, path, error });
    return refuse("SERVICE_UNAVAILABLE", "The service is not available. Try again later", requestId);
  }
}
