import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import type { ErrorCode } from "@repo/contracts";
import { catchError, type Observable, throwError } from "rxjs";

import { ApiException } from "../../../../platform/errors/api-exception.js";
import {
  DatasetChangeRejectedError,
  DatasetMoveRejectedError,
  DatasetPlaceRejectedError,
  DatasetRowNotFoundError,
  DatasetRowRejectedError,
  type ShowcaseDatasetFailure,
  ShowcaseDatasetUseCaseError,
} from "../../application/showcase-dataset-errors.js";

/** The error code of each reason why a use case could not be carried out. */
const FAILURE_CODES: Readonly<Record<ShowcaseDatasetFailure, ErrorCode>> = {
  "dataset-not-found": "NOT_FOUND",
  "row-not-found": "NOT_FOUND",
  "version-conflict": "CONFLICT",
  "change-rejected": "VALIDATION_FAILED",
  "row-rejected": "VALIDATION_FAILED",
  "not-a-visit-plan": "VALIDATION_FAILED",
  "not-an-slo-set": "VALIDATION_FAILED",
  "count-conflict": "CONFLICT",
  "not-ordered": "VALIDATION_FAILED",
  "move-rejected": "VALIDATION_FAILED",
  "place-rejected": "VALIDATION_FAILED",
  "not-a-job-queue": "VALIDATION_FAILED",
  "job-not-failed": "VALIDATION_FAILED",
  "sheet-not-found": "NOT_FOUND",
  "cell-rejected": "VALIDATION_FAILED",
};

/** The API's error for a failure of a showcase dataset, with its message and, for a refused change or row, each field's issue. */
export function toApiError(error: Error): Error {
  if (error instanceof DatasetChangeRejectedError) {
    const fieldErrors = Object.fromEntries(
      [...error.issues].map(([field, issue]: [string, string]): [string, string[]] => [`body.changes.${field}`, [issue]]),
    );
    return new ApiException("VALIDATION_FAILED", error.message, fieldErrors);
  }
  if (error instanceof DatasetRowRejectedError) {
    const fieldErrors = Object.fromEntries(
      [...error.issues].map(([field, issue]: [string, string]): [string, string[]] => [`body.values.${field}`, [issue]]),
    );
    return new ApiException("VALIDATION_FAILED", error.message, fieldErrors);
  }
  if (error instanceof DatasetPlaceRejectedError) {
    return new ApiException("VALIDATION_FAILED", error.message, { "body.afterRowId": [error.issue] });
  }
  if (error instanceof DatasetMoveRejectedError) {
    return new ApiException("VALIDATION_FAILED", error.message, { "body.beforeRowId": [error.issue] });
  }
  if (error instanceof DatasetRowNotFoundError) {
    return new ApiException("NOT_FOUND", error.message, {}, { code: "row-gone" });
  }
  if (error instanceof ShowcaseDatasetUseCaseError) return new ApiException(FAILURE_CODES[error.failure], error.message);

  return error;
}

/** Answers a failed use case of the showcase datasets with the error code the contract gives it. */
export class ShowcaseDatasetErrorsInterceptor<TValue> implements NestInterceptor<TValue, TValue> {
  /** Translates what the handler throws. */
  public intercept(_context: ExecutionContext, next: CallHandler<TValue>): Observable<TValue> {
    return next.handle().pipe(catchError((error: Error): Observable<TValue> => throwError((): Error => toApiError(error))));
  }
}
