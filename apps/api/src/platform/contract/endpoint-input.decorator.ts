import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import { type Endpoint, type EndpointRequestInput, parseInput, toFieldErrors } from "@repo/contracts";
import { z } from "zod";

import { ApiException } from "../errors/api-exception.js";
import type { ApiRequest } from "./http-request.js";

/**
 * Reads the parts of a request that an endpoint has and checks them against its contract.
 *
 * A body in another format than JSON is refused by name. It would otherwise look like a missing body, and an HTML form
 * on another site must not be able to pass for a call from our own client.
 */
export function readInput<TEndpoint extends Endpoint>(endpoint: TEndpoint, request: ApiRequest): EndpointRequestInput<TEndpoint> {
  const isOtherFormat = request.get("content-type") !== undefined && request.is("application/json") === false;
  if (endpoint.input.shape.body !== undefined && isOtherFormat) {
    throw new ApiException("UNSUPPORTED_MEDIA_TYPE", "Send the body as application/json");
  }

  try {
    return parseInput(endpoint, { params: request.params, query: request.query, body: request.body });
  } catch (error) {
    if (error instanceof z.ZodError)
      throw new ApiException("VALIDATION_FAILED", "Some fields are not valid", toFieldErrors(error));
    throw error;
  }
}

/** Hands a handler its checked input. The handler decorators apply it to the first parameter. */
export const EndpointInput = createParamDecorator(
  (endpoint: Endpoint, context: ExecutionContext): EndpointRequestInput<Endpoint> =>
    readInput(endpoint, context.switchToHttp().getRequest<ApiRequest>()),
);
