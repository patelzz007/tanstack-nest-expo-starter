import { randomUUID } from "node:crypto";

import { type ArgumentsHost, Catch, type ExceptionFilter, Logger } from "@nestjs/common";
import { ERROR_STATUS } from "@repo/contracts";
import type { Request, Response } from "express";

import { isServerFault, toApiException, toErrorEnvelope } from "./error-envelope.js";

/**
 * Answers every failed request with the contract's error envelope: thrown exceptions, unknown routes and bodies that
 * cannot be parsed. The details of an unexpected error go to the log only, under the request ID the caller was given.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter<Error> {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  /** Logs the error and sends the envelope, unless a response is already on its way. */
  public catch(error: Error, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const { method, path } = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const exception = toApiException(error);
    const requestId = randomUUID();
    const entry = { requestId, method, path, code: exception.code };

    if (isServerFault(exception)) this.logger.error(entry, error.stack);
    else this.logger.debug(entry);

    // Nothing more can be said once the headers are out. Closing the connection tells the caller that it failed.
    if (response.headersSent) response.destroy();
    else response.status(ERROR_STATUS[exception.code]).json(toErrorEnvelope(exception, requestId));
  }
}
