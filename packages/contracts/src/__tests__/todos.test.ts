import { describe, expect, it } from "vite-plus/test";

import {
  compareTodosBy,
  CreateTodoSchema,
  ReplaceTodoSchema,
  type Todo,
  TodoChangeSchema,
  TodoFiltersSchema,
  TodoParamsSchema,
  TodoSchema,
  type TodoSort,
  UpdateTodoSchema,
} from "../index.js";
import { todo, TODO_ID } from "../../test/fixtures.js";

describe("TodoSchema", () => {
  it("accepts a todo", () => {
    expect(TodoSchema.parse(todo)).toEqual(todo);
  });

  it("reads one ID the same way in capitals and in small letters, wherever it comes in", () => {
    const id = TODO_ID.toUpperCase();
    expect(TodoSchema.parse({ ...todo, id }).id).toBe(TODO_ID);
    expect(TodoParamsSchema.parse({ id })).toEqual({ id: TODO_ID });
    expect(CreateTodoSchema.parse({ id, title: "Buy milk" }).id).toBe(TODO_ID);
  });

  it("may say that the todo is locked", () => {
    expect(TodoSchema.parse({ ...todo, locked: true }).locked).toBe(true);
  });

  it.each([
    ["an ID that is not a UUID", { ...todo, id: "1" }],
    ["an empty title", { ...todo, title: "" }],
    ["a time that is not epoch milliseconds", { ...todo, createdAt: "2026-01-02" }],
  ])("rejects %s", (_reason, value) => {
    expect(TodoSchema.safeParse(value).success).toBe(false);
  });
});

describe("CreateTodoSchema", () => {
  it("trims the title and starts as not done", () => {
    expect(CreateTodoSchema.parse({ title: "  Buy milk " })).toEqual({ title: "Buy milk", done: false });
  });

  it("keeps the ID a client chose", () => {
    expect(CreateTodoSchema.parse({ id: TODO_ID, title: "Buy milk" }).id).toBe(TODO_ID);
  });

  it("accepts a title of 200 characters but not of 201", () => {
    expect(CreateTodoSchema.safeParse({ title: "a".repeat(200) }).success).toBe(true);
    expect(CreateTodoSchema.safeParse({ title: "a".repeat(201) }).success).toBe(false);
  });

  it.each([
    ["a title of spaces", { title: "   " }],
    ["a field that a client may not set", { title: "Buy milk", createdAt: 1 }],
    ["a lock", { title: "Buy milk", locked: true }],
  ])("rejects %s", (_reason, value) => {
    expect(CreateTodoSchema.safeParse(value).success).toBe(false);
  });
});

describe("ReplaceTodoSchema", () => {
  it("needs every field", () => {
    expect(ReplaceTodoSchema.safeParse({ title: "Buy milk", done: true }).success).toBe(true);
    expect(ReplaceTodoSchema.safeParse({ title: "Buy milk" }).success).toBe(false);
  });
});

describe("UpdateTodoSchema", () => {
  it("accepts any one field, without inventing the others", () => {
    expect(UpdateTodoSchema.parse({ done: false })).toEqual({ done: false });
    expect(UpdateTodoSchema.parse({ title: "Buy oats" })).toEqual({ title: "Buy oats" });
  });

  it("rejects a change of nothing, and of the lock", () => {
    expect(UpdateTodoSchema.safeParse({}).success).toBe(false);
    expect(UpdateTodoSchema.safeParse({ done: true, locked: false }).success).toBe(false);
  });
});

describe("TodoFiltersSchema", () => {
  it("accepts no filters, and rejects one it does not know", () => {
    expect(TodoFiltersSchema.parse({})).toEqual({});
    expect(TodoFiltersSchema.safeParse({ owner: "me" }).success).toBe(false);
  });
});

describe("TodoChangeSchema", () => {
  it.each([
    [{ type: "todo.created.v1", todo }],
    [{ type: "todo.updated.v1", todo }],
    [{ type: "todo.removed.v1", id: TODO_ID }],
    [{ type: "todos.changed.v1" }],
  ])("accepts %o", (change) => {
    expect(TodoChangeSchema.parse(change)).toEqual(change);
  });

  it("rejects a removal that carries no ID", () => {
    expect(TodoChangeSchema.safeParse({ type: "todo.removed.v1", todo }).success).toBe(false);
  });
});

describe("compareTodosBy", () => {
  /** A todo that is told apart by the last digit of its ID. */
  const at = (digit: number, changes: Partial<Todo>): Todo => ({ ...todo, id: TODO_ID.replace(/0$/, String(digit)), ...changes });
  const tenth = at(1, { title: "Step 10", createdAt: 1, updatedAt: 9 });
  const ninth = at(2, { title: "step 9", createdAt: 2, updatedAt: 5, done: true });
  const twin = at(3, { title: "STEP 9", createdAt: 2, updatedAt: 7 });

  it.each<{ sort: TodoSort; asc: Todo[]; desc: Todo[] }>([
    { sort: "title", asc: [ninth, twin, tenth], desc: [tenth, ninth, twin] },
    { sort: "done", asc: [twin, tenth, ninth], desc: [ninth, twin, tenth] },
    { sort: "createdAt", asc: [tenth, ninth, twin], desc: [ninth, twin, tenth] },
    { sort: "updatedAt", asc: [ninth, twin, tenth], desc: [tenth, twin, ninth] },
  ])("sorts by $sort, and equal ones by age and ID", ({ sort, asc, desc }) => {
    expect([twin, tenth, ninth].toSorted(compareTodosBy(sort, "asc"))).toEqual(asc);
    expect([twin, tenth, ninth].toSorted(compareTodosBy(sort, "desc"))).toEqual(desc);
    expect(compareTodosBy(sort, "asc")(twin, twin)).toBe(0);
  });
});
