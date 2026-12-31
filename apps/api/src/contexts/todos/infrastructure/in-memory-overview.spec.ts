import { MAX_OVERVIEW_DAYS } from "@repo/contracts/admin";

import { idOf, stateOf } from "../../../../test/support/todo-use-cases.js";
import { Todo } from "../domain/todo.js";
import { InMemoryOverview, summarise } from "./in-memory-overview.js";
import { InMemoryTodos } from "./in-memory-todos.js";
import { InMemoryTrash } from "./in-memory-trash.js";
import type { TodoRecord } from "./todo-records.js";

const DAY_MS = 86_400_000;

/** A stored todo with a number in its ID. */
const record = (index: number, changes: Partial<TodoRecord> = {}): TodoRecord => ({
  id: idOf(index),
  title: `Todo ${index}`,
  done: false,
  createdAt: index,
  updatedAt: index,
  ...changes,
});

describe("summarise", () => {
  it("counts, and shares the todos out over the days they were added", () => {
    const todos = [
      record(1, { createdAt: 3 * DAY_MS, done: true }),
      record(2, { createdAt: DAY_MS + 1, locked: true }),
      record(3, { createdAt: DAY_MS * 2 - 1 }),
      record(4, { createdAt: DAY_MS, locked: false }),
    ];

    expect(summarise(todos, 7)).toEqual({
      total: 4,
      open: 3,
      done: 1,
      locked: 1,
      trashed: 7,
      completionRate: 0.25,
      addedPerDay: [
        { day: DAY_MS, count: 3 },
        { day: 3 * DAY_MS, count: 1 },
      ],
    });
  });

  it("has a rate without todos, and only the latest days", () => {
    expect(summarise([], 0)).toMatchObject({ total: 0, completionRate: 0, addedPerDay: [] });

    const { addedPerDay } = summarise(
      Array.from({ length: MAX_OVERVIEW_DAYS + 5 }, (_, index) => record(index, { createdAt: index * DAY_MS })),
      0,
    );
    expect(addedPerDay).toHaveLength(MAX_OVERVIEW_DAYS);
    expect(addedPerDay.at(-1)?.day).toBe((MAX_OVERVIEW_DAYS + 4) * DAY_MS);
  });
});

describe("InMemoryOverview", () => {
  it("works the numbers out from the list and the trash as they are now", () => {
    const todos = new InMemoryTodos([record(1), record(2, { done: true })]);
    const trash = new InMemoryTrash();
    const overview = new InMemoryOverview(todos, trash);
    expect(overview.overview()).toMatchObject({ total: 2, done: 1, trashed: 0 });

    trash.put(Todo.rehydrate(stateOf(3, { trashedAt: 5 })));
    todos.delete(idOf(2));
    expect(overview.overview()).toMatchObject({ total: 1, done: 0, trashed: 1 });
  });
});
