import { applyDecorators, HttpCode, HttpStatus, RequestMapping, RequestMethod, UseInterceptors } from "@nestjs/common";
import {
  type EndpointOutput,
  type EndpointRequestInput,
  type HttpEndpoint,
  type HttpMethod,
  needsIdempotencyKey,
} from "@repo/contracts";

import { IdempotencyInterceptor } from "../idempotency/idempotency.interceptor.js";
import { documentEndpoint } from "./endpoint-docs.js";
import { EndpointInput } from "./endpoint-input.decorator.js";
import { EnvelopeInterceptor } from "./envelope.interceptor.js";
import type { HandlerDecorator } from "./handler-decorator.js";

const REQUEST_METHODS: Readonly<Record<HttpMethod, RequestMethod>> = {
  GET: RequestMethod.GET,
  QUERY: RequestMethod.QUERY,
  POST: RequestMethod.POST,
  PUT: RequestMethod.PUT,
  PATCH: RequestMethod.PATCH,
  DELETE: RequestMethod.DELETE,
};

export interface HttpHandlerOptions {
  /** The status of a success. By default 201 for POST and 200 for everything else. */
  readonly status?: number;
  /** Whether an `Idempotency-Key` makes a repeated request return the first response. By default for POST, PATCH and DELETE. */
  readonly keyed?: boolean;
}

/**
 * Makes a controller method the implementation of an endpoint in the contract. The method, the path, the validation,
 * the envelope and the documentation all come from the contract, so the controller itself is a plain `@Controller()`.
 */
export function HttpHandler<TEndpoint extends HttpEndpoint>(
  endpoint: TEndpoint,
  options: HttpHandlerOptions = {},
): HandlerDecorator<EndpointRequestInput<TEndpoint>, EndpointOutput<TEndpoint> | Promise<EndpointOutput<TEndpoint>>> {
  const { method, path } = endpoint;
  const { status = method === "POST" ? HttpStatus.CREATED : HttpStatus.OK, keyed = needsIdempotencyKey(method) } = options;
  const envelope = new EnvelopeInterceptor(endpoint);

  return <TMethod>(target: object, name: string, descriptor: TypedPropertyDescriptor<TMethod>): void => {
    EndpointInput(endpoint)(target, name, 0);
    applyDecorators(
      RequestMapping({ path, method: REQUEST_METHODS[method] }),
      HttpCode(status),
      UseInterceptors(...(keyed ? [IdempotencyInterceptor] : []), envelope),
      documentEndpoint(endpoint, { status, keyed }),
    )(target, name, descriptor);
  };
}
