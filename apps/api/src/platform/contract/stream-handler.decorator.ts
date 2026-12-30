import { applyDecorators, HttpStatus, Sse, UseInterceptors } from "@nestjs/common";
import type { EndpointOutput, EndpointRequestInput, StreamEndpoint } from "@repo/contracts";
import type { Observable } from "rxjs";

import { documentEndpoint } from "./endpoint-docs.js";
import { EndpointInput } from "./endpoint-input.decorator.js";
import type { HandlerDecorator } from "./handler-decorator.js";
import { StreamInterceptor } from "./stream.interceptor.js";

/** How many characters may wait for a client that does not read. Past this it is disconnected. */
const MAX_WAITING_CHARACTERS = 256 * 1024;

/**
 * Makes a controller method the source of a stream in the contract. Declare it before a handler whose path has a
 * variable part in the same place, because Express takes the first route that fits.
 */
export function StreamHandler<TEndpoint extends StreamEndpoint>(
  endpoint: TEndpoint,
): HandlerDecorator<EndpointRequestInput<TEndpoint>, Observable<EndpointOutput<TEndpoint>>> {
  const stream = new StreamInterceptor(endpoint);

  return <TMethod>(target: object, name: string, descriptor: TypedPropertyDescriptor<TMethod>): void => {
    EndpointInput(endpoint)(target, name, 0);
    applyDecorators(
      Sse(endpoint.path, { maxPendingDataLength: MAX_WAITING_CHARACTERS }),
      UseInterceptors(stream),
      documentEndpoint(endpoint, { status: HttpStatus.OK, keyed: false }),
    )(target, name, descriptor);
  };
}
