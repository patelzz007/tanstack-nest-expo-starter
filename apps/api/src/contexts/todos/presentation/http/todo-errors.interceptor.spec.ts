import type { CallHandler } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host.js";
import { lastValueFrom, of, throwError } from "rxjs";

import { ApiException } from "../../../../platform/errors/api-exception.js";
import {
  TodoIdInUseError,
  TodoIdTakenError,
  TodoListFullError,
  TodoNotFoundError,
  TodoNotTrashedError,
} from "../../application/todo-errors.js";
import { TodoInTrashError, TodoLockedError, TodoNotInTrashError, TodoTitleLengthError } from "../../domain/todo-errors.js";
import { toApiError, TodoErrorsInterceptor } from "./todo-errors.interceptor.js";

describe("toApiError", () => {
  it.each([
    { error: new TodoNotFoundError(), code: "NOT_FOUND" },
    { error: new TodoNotTrashedError(), code: "NOT_FOUND" },
    { error: new TodoIdTakenError(), code: "CONFLICT" },
    { error: new TodoListFullError(), code: "CONFLICT" },
    { error: new TodoIdInUseError(), code: "CONFLICT" },
    { error: new TodoLockedError(), code: "CONFLICT" },
    { error: new TodoInTrashError(), code: "CONFLICT" },
    { error: new TodoNotInTrashError(), code: "CONFLICT" },
    { error: new TodoTitleLengthError(200), code: "VALIDATION_FAILED" },
  ])("answers $error.message with $code", ({ error, code }) => {
    const translated = toApiError(error);

    expect(translated).toBeInstanceOf(ApiException);
    expect(translated).toMatchObject({ code, message: error.message });
  });

  it("leaves any other error as it is", () => {
    const error = new Error("A bug");
    expect(toApiError(error)).toBe(error);
  });
});

describe("TodoErrorsInterceptor", () => {
  const interceptor = new TodoErrorsInterceptor<string>();
  const context = new ExecutionContextHost([]);

  it("passes a result on, and translates a failure", async () => {
    const result: CallHandler<string> = { handle: () => of("done") };
    const failure: CallHandler<string> = { handle: () => throwError(() => new TodoNotFoundError()) };

    expect(await lastValueFrom(interceptor.intercept(context, result))).toBe("done");
    await expect(lastValueFrom(interceptor.intercept(context, failure))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
