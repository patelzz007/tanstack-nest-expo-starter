import type { CallHandler } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host.js";
import { lastValueFrom, of, throwError } from "rxjs";

import { ApiException } from "../../../../platform/errors/api-exception.js";
import {
  DatasetChangeRejectedError,
  DatasetMoveRejectedError,
  DatasetPlaceRejectedError,
  DatasetNotFoundError,
  DatasetNotOrderedError,
  DatasetRowConflictError,
  DatasetRowNotFoundError,
  DatasetRowRejectedError,
} from "../../application/showcase-dataset-errors.js";
import { ShowcaseDatasetErrorsInterceptor, toApiError } from "./showcase-dataset-errors.interceptor.js";

/** The code and field errors of the API error an error becomes. */
function answerOf(error: Error): { code: string; fieldErrors: object } | Error {
  const answer = toApiError(error);
  return answer instanceof ApiException ? { code: answer.code, fieldErrors: answer.fieldErrors } : answer;
}

describe("the showcase datasets' errors", () => {
  it("answer a missing dataset or row with NOT_FOUND and a row that moved on with CONFLICT", () => {
    expect(answerOf(new DatasetNotFoundError())).toEqual({ code: "NOT_FOUND", fieldErrors: {} });
    expect(answerOf(new DatasetRowNotFoundError())).toEqual({ code: "NOT_FOUND", fieldErrors: {} });
    expect(answerOf(new DatasetRowConflictError(3))).toEqual({ code: "CONFLICT", fieldErrors: {} });
    const gone = toApiError(new DatasetRowNotFoundError());
    expect(gone instanceof ApiException ? gone.refusal : null).toEqual({ code: "row-gone" });
    const missing = toApiError(new DatasetNotFoundError());
    expect(missing instanceof ApiException ? missing.refusal : undefined).toBeNull();
  });

  it("answer a refused change with VALIDATION_FAILED, naming each field where the request set it", () => {
    const rejected = new DatasetChangeRejectedError(new Map([["amount", "This field takes a number"]]));

    expect(answerOf(rejected)).toEqual({
      code: "VALIDATION_FAILED",
      fieldErrors: { "body.changes.amount": ["This field takes a number"] },
    });
  });

  it("answer a refused row with VALIDATION_FAILED, naming each field among the values sent", () => {
    const rejected = new DatasetRowRejectedError(new Map([["title", "This field cannot be empty"]]));

    expect(answerOf(rejected)).toEqual({
      code: "VALIDATION_FAILED",
      fieldErrors: { "body.values.title": ["This field cannot be empty"] },
    });
  });

  it("answer a dataset with no manual order, and a move to a place a row cannot take, with VALIDATION_FAILED", () => {
    expect(answerOf(new DatasetNotOrderedError())).toEqual({ code: "VALIDATION_FAILED", fieldErrors: {} });
    expect(answerOf(new DatasetMoveRejectedError("No row has this id"))).toEqual({
      code: "VALIDATION_FAILED",
      fieldErrors: { "body.beforeRowId": ["No row has this id"] },
    });
    expect(answerOf(new DatasetPlaceRejectedError("No row has this id"))).toEqual({
      code: "VALIDATION_FAILED",
      fieldErrors: { "body.afterRowId": ["No row has this id"] },
    });
  });

  it("leave any other error as it is", () => {
    const other = new Error("boom");

    expect(toApiError(other)).toBe(other);
  });

  it("pass a result on, and translate what a handler throws", async () => {
    const interceptor = new ShowcaseDatasetErrorsInterceptor<string>();
    const context = new ExecutionContextHost([]);
    const result: CallHandler<string> = { handle: () => of("done") };
    const failure: CallHandler<string> = { handle: () => throwError(() => new DatasetNotFoundError()) };

    expect(await lastValueFrom(interceptor.intercept(context, result))).toBe("done");
    await expect(lastValueFrom(interceptor.intercept(context, failure))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
