import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import type { ErrorCode } from "@repo/contracts";
import { catchError, type Observable, throwError } from "rxjs";

import { ApiException } from "../../../../platform/errors/api-exception.js";
import { type TodoFailure, TodoUseCaseError } from "../../application/todo-errors.js";
import { type TodoRule, TodoRuleError } from "../../domain/todo-errors.js";

/** The error code of each rule of a todo. A title is checked by the contract first, so a bad one rarely gets this far. */
const RULE_CODES: Readonly<Record<TodoRule, ErrorCode>> = {
  "title-length": "VALIDATION_FAILED",
  locked: "CONFLICT",
  "in-trash": "CONFLICT",
  "not-in-trash": "CONFLICT",
};

/** The error code of each reason why a use case could not be carried out. */
const FAILURE_CODES: Readonly<Record<TodoFailure, ErrorCode>> = {
  "not-found": "NOT_FOUND",
  "not-in-trash": "NOT_FOUND",
  "id-taken": "CONFLICT",
  "list-full": "CONFLICT",
  "id-in-use": "CONFLICT",
};

/** The API's error for a failure of the todos, with its message. Any other error is left as it is. */
export function toApiError(error: Error): Error {
  if (error instanceof TodoRuleError) return new ApiException(RULE_CODES[error.rule], error.message);
  if (error instanceof TodoUseCaseError) return new ApiException(FAILURE_CODES[error.failure], error.message);

  return error;
}

/** Answers a broken rule or a failed use case of the todos with the error code the contract gives it. */
export class TodoErrorsInterceptor<TValue> implements NestInterceptor<TValue, TValue> {
  /** Translates what the handler throws. */
  public intercept(_context: ExecutionContext, next: CallHandler<TValue>): Observable<TValue> {
    return next.handle().pipe(catchError((error: Error): Observable<TValue> => throwError((): Error => toApiError(error))));
  }
}
