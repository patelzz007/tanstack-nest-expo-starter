import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import {
  encodeOutput,
  type EndpointOutput,
  type EndpointWireOutput,
  type HttpEndpoint,
  type UploadEndpoint,
} from "@repo/contracts";
import { map, type Observable } from "rxjs";

/**
 * Puts the success envelope on what a handler returns. Fields the contract does not name are dropped, and a value that
 * does not match the contract is a server error rather than a response the client cannot read.
 */
export class EnvelopeInterceptor<TEndpoint extends HttpEndpoint | UploadEndpoint> implements NestInterceptor<
  EndpointOutput<TEndpoint>,
  EndpointWireOutput<TEndpoint>
> {
  public constructor(private readonly endpoint: TEndpoint) {}

  /** Encodes the handler's result. */
  public intercept(
    _context: ExecutionContext,
    next: CallHandler<EndpointOutput<TEndpoint>>,
  ): Observable<EndpointWireOutput<TEndpoint>> {
    return next.handle().pipe(map((value): EndpointWireOutput<TEndpoint> => encodeOutput(this.endpoint, value)));
  }
}
