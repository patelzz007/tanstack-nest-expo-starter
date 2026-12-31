import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { idOf, stateOf } from "../../../../test/support/todo-use-cases.js";
import type { TodoLock } from "../domain/todo-state.js";
import { TodoTitle } from "../domain/todo-title.js";
import { Todo } from "../domain/todo.js";
import { InMemoryTodos } from "./in-memory-todos.js";
import { MAX_TODOS, readSeed, type TodoRecord, toRecord, toTodo } from "./todo-records.js";

/** A stored todo with a number in its ID. */
const record = (index: number, createdAt = 0, changes: Partial<TodoRecord> = {}): TodoRecord => ({
  id: idOf(index),
  title: `Todo ${index}`,
  done: false,
  createdAt,
  updatedAt: createdAt,
  ...changes,
});

describe("readSeed", () => {
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "todos-"));
  });

  afterAll(async () => {
    await rm(directory, { recursive: true });
  });

  /** Writes a seed file and reads it back. */
  const read = async (content: string): Promise<TodoRecord[]> => {
    const file = join(directory, "seed.json");
    await writeFile(file, content);
    return readSeed(pathToFileURL(file));
  };

  it("reads todos that match the contract", async () => {
    expect(await read(JSON.stringify([record(1)]))).toEqual([record(1)]);
  });

  it.each([
    { name: "a todo is not valid", content: JSON.stringify([{ ...record(1), id: "1" }]), message: "Invalid UUID" },
    { name: "an ID occurs twice", content: JSON.stringify([record(1), record(1)]), message: "IDs must be unique" },
    { name: "it is not JSON", content: "[", message: "JSON" },
  ])("fails when $name", async ({ content, message }) => {
    await expect(read(content)).rejects.toThrow(message);
  });
});

describe("the mapping between a record and a todo", () => {
  it.each<{ locked: boolean | undefined; lock: TodoLock }>([
    { locked: undefined, lock: "never-locked" },
    { locked: true, lock: "locked" },
    { locked: false, lock: "unlocked" },
  ])("reads `locked: $locked` as $lock and back", ({ locked, lock }) => {
    const stored = record(1, 5, locked === undefined ? {} : { locked });
    const todo = toTodo(stored);

    expect(todo.state.lock).toBe(lock);
    expect(todo.state.trashedAt).toBeNull();
    expect(toRecord(todo)).toEqual(stored);
  });

  it("keeps when a todo was moved to the trash, which the record of the list does not hold", () => {
    expect(toTodo(record(1), 9).state.trashedAt).toBe(9);
  });
});

describe("InMemoryTodos", () => {
  it("stores aggregates as records, in the order they were first stored", () => {
    const todos = new InMemoryTodos([record(1), record(2)]);
    const first = todos.find(idOf(1));
    first?.amend({ done: true }, 7);
    if (first !== undefined) todos.save(first);
    todos.save(Todo.create(idOf(3), { title: TodoTitle.of("New"), done: false }, 8));
    todos.delete(idOf(2));

    expect(todos.byId(idOf(1))).toEqual({ ...record(1), done: true, updatedAt: 7 });
    expect(todos.find(idOf(2))).toBeUndefined();
    expect(todos.byId(idOf(2))).toBeUndefined();
    expect(todos.all().map(({ id }) => id)).toEqual([idOf(1), idOf(3)]);
    expect(todos.snapshot().map(({ id }) => id)).toEqual([idOf(1), idOf(3)]);
  });

  it("goes back to the todos it started with when asked, as new aggregates each time", () => {
    const todos = new InMemoryTodos([record(1), record(2)]);
    todos.save(Todo.rehydrate(stateOf(9)));
    const starting = todos.load();
    todos.replaceAll(starting);

    expect(todos.snapshot()).toEqual([record(1), record(2)]);
    expect(todos.load().at(0)).not.toBe(starting.at(0));
  });

  it("has room until it holds as many todos as fit in memory", () => {
    const todos = new InMemoryTodos(Array.from({ length: MAX_TODOS - 1 }, (_, index) => record(index)));
    expect(todos.hasRoom()).toBe(true);

    todos.save(Todo.rehydrate(stateOf(MAX_TODOS)));
    expect(todos.hasRoom()).toBe(false);
  });

  it("pages through todos of the same millisecond without losing one", () => {
    const todos = new InMemoryTodos([record(3), record(1), record(2), record(4, 1)]);
    const first = todos.page({}, { limit: 2 });
    const second = todos.page({}, { limit: 2, cursor: first.meta.nextCursor ?? "" });

    expect([...first.data, ...second.data]).toEqual([record(4, 1), record(1), record(2), record(3)]);
    expect(second.meta.nextCursor).toBeNull();
  });

  it("filters by text, whatever the case, and by whether a todo is done", () => {
    const todos = new InMemoryTodos([
      record(1, 0, { title: "Buy milk" }),
      record(2, 1, { title: "MILK", done: true }),
      record(3),
    ]);

    expect(todos.page({ text: "milk" }, { limit: 9 }).data.map(({ id }) => id)).toEqual([idOf(2), idOf(1)]);
    expect(todos.page({ text: "milk", done: false }, { limit: 9 }).data.map(({ id }) => id)).toEqual([idOf(1)]);
    expect(todos.page({}, { limit: 9, page: 9, sort: "title", order: "asc" }).meta).toEqual({
      nextCursor: null,
      limit: 9,
      total: 3,
    });
  });
});
