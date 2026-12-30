import { Controller, createParamDecorator, type ExecutionContext, HttpStatus, Inject } from "@nestjs/common";
import { batchEndpoint, type BatchResult, type EndpointRequestInput } from "@repo/contracts";

import { HttpHandler } from "../contract/http-handler.decorator.js";
import type { ApiRequest } from "../contract/http-request.js";
import { BatchDispatcher, FORWARDED_HEADERS } from "./batch.dispatcher.js";

/** Picks the headers that every call of a batch inherits. */
const InheritedHeaders = createParamDecorator((names: readonly string[], context: ExecutionContext): Record<string, string> => {
  const request = context.switchToHttp().getRequest<ApiRequest>();

  return Object.fromEntries(
    names.flatMap((name): [string, string][] => {
      const value = request.get(name);
      return value === undefined ? [] : [[name, value]];
    }),
  );
});

/** Takes several calls in one request. */
@Controller()
export class BatchController {
  public constructor(@Inject(BatchDispatcher) private readonly dispatcher: BatchDispatcher) {}

  /**
   * Runs the calls and returns one result for each. A key on the batch itself is ignored: its calls have their own,
   * and remembering the whole batch would also remember the calls that failed.
   */
  @HttpHandler(batchEndpoint, { status: HttpStatus.OK, keyed: false })
  public run(
    { body: { calls } }: EndpointRequestInput<typeof batchEndpoint>,
    @InheritedHeaders(FORWARDED_HEADERS) headers: Record<string, string>,
  ): Promise<BatchResult[]> {
    return this.dispatcher.run(calls, headers);
  }
}
