import { CreateTodoSchema, ReplaceTodoSchema, TodoSchema } from "@repo/contracts";
import type { z } from "zod";

import { TodoTitleLengthError } from "../domain/todo-errors.js";
import { MAX_TITLE_LENGTH, TodoTitle } from "../domain/todo-title.js";

/** Every title of the contract: the stored todo's, and those a person types for a new todo or a replaced one. */
const CONTRACT_TITLES: ReadonlyArray<z.ZodType<string>> = [
  TodoSchema.shape.title,
  CreateTodoSchema.shape.title,
  ReplaceTodoSchema.shape.title,
];

// The domain keeps its own limit, because it may not import the contract. Checking both sides of both ends of its range
// fails as soon as either moves a limit alone.
describe("the title rules of the contract and of a todo", () => {
  it.each([1, MAX_TITLE_LENGTH])("both take a title of %i characters", (length) => {
    const text = "x".repeat(length);

    expect(TodoTitle.of(text).text).toBe(text);
    for (const title of CONTRACT_TITLES) expect(title.safeParse(text).success).toBe(true);
  });

  it.each([0, MAX_TITLE_LENGTH + 1])("both refuse a title of %i characters", (length) => {
    const text = "x".repeat(length);

    expect(() => TodoTitle.of(text)).toThrow(TodoTitleLengthError);
    for (const title of CONTRACT_TITLES) expect(title.safeParse(text).success).toBe(false);
  });
});
