import { CreateTodoSchema, ReplaceTodoSchema, TodoSchema } from "@repo/contracts";
import type { z } from "zod";

import { idOf, stateOf } from "../../../../test/support/todo-use-cases.js";
import { toApiException } from "../../../platform/errors/error-envelope.js";
import { TodoRuleError, TodoTitleLengthError } from "../domain/todo-errors.js";
import { MAX_TITLE_LENGTH, TodoTitle } from "../domain/todo-title.js";
import { Todo } from "../domain/todo.js";
import { InMemoryTodos } from "./in-memory-todos.js";
import { type TodoRecord, toRecord, toTodo, UnreadableTodoRecordError } from "./todo-records.js";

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

describe("a stored todo that breaks the rules of a todo", () => {
  const stored: TodoRecord = { id: idOf(1), title: "", done: false, createdAt: 0, updatedAt: 0 };
  /** Reads the record back as a todo. */
  const read = (): Todo => toTodo(stored);

  it("cannot be read back, which the store is to blame for and not the caller", () => {
    expect(read).toThrow(UnreadableTodoRecordError);
    expect(read).toThrow(`The stored todo ${idOf(1)} cannot be read back`);
    expect(read).toThrow(expect.objectContaining({ name: "UnreadableTodoRecordError", cause: expect.any(TodoTitleLengthError) }));
    expect(read).not.toThrow(TodoRuleError);
  });

  it("is answered as an internal error", () => {
    expect(toApiException(new UnreadableTodoRecordError(idOf(1), {})).code).toBe("INTERNAL_ERROR");
  });
});

describe("the record of a todo on the list", () => {
  it("refuses a todo in the trash, as the trash refuses one that is not, rather than drop when it was deleted", () => {
    const trashed = Todo.rehydrate(stateOf(1, { trashedAt: 5 }));
    const list = new InMemoryTodos([]);

    expect(() => toRecord(trashed)).toThrow("A todo in the trash cannot be kept on the list");
    expect(() => list.save(trashed)).toThrow("A todo in the trash cannot be kept on the list");
    expect(list.byId(idOf(1))).toBeUndefined();
  });
});
