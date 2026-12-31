import { MAX_PAGE_SIZE, type Page } from "@repo/contracts";

import { idOf, stateOf } from "../../../../test/support/todo-use-cases.js";
import type { TodoState } from "../domain/todo-state.js";
import { TodoTitle } from "../domain/todo-title.js";
import { Todo } from "../domain/todo.js";
import { InMemoryTrash, MAX_TRASHED_TODOS } from "./in-memory-trash.js";

/** A todo with a number in its ID that was moved to the trash at this moment. */
const trashed = (index: number, at: number, changes: Partial<TodoState> = {}): Todo =>
  Todo.rehydrate(stateOf(index, { ...changes, trashedAt: at }));

/** Reads a list to its end, page by page. */
function readAll<TItem>(read: (query: { cursor?: string; limit: number }) => Page<TItem>, limit = MAX_PAGE_SIZE): TItem[] {
  const items: TItem[] = [];
  let cursor: string | null | undefined;
  do {
    const { data, meta } = read({ limit, ...(cursor ? { cursor } : {}) });
    items.push(...data);
    cursor = meta.nextCursor;
  } while (cursor !== null);
  return items;
}

describe("InMemoryTrash", () => {
  it("lists the latest deleted first and reads each once, also those of one millisecond", () => {
    const trash = new InMemoryTrash();
    for (const index of [3, 1, 2]) trash.put(trashed(index, 1000));
    trash.put(trashed(4, 2000));

    expect(readAll((query) => trash.page(query), 1).map(({ id }) => id)).toEqual([4, 1, 2, 3].map(idOf));
    expect(trash.page({ limit: 1 }).data).toEqual([
      { id: idOf(4), title: "Todo 4", done: false, createdAt: 4, updatedAt: 4, deletedAt: 2000 },
    ]);
  });

  it("drops the earliest deleted when it is full, so that deleting always works", () => {
    const trash = new InMemoryTrash();
    for (let index = 0; index < MAX_TRASHED_TODOS + 2; index += 1) trash.put(trashed(index, index));

    const left = readAll((query) => trash.page(query)).map(({ id }) => id);
    expect(left).toHaveLength(MAX_TRASHED_TODOS);
    expect(trash.size).toBe(MAX_TRASHED_TODOS);
    expect(left).not.toContain(idOf(0));
    expect(left).not.toContain(idOf(1));
    expect(left).toContain(idOf(2));
  });

  it("keeps the later of two deleted todos with one ID, in its later place", () => {
    const trash = new InMemoryTrash();
    trash.put(trashed(1, 10));
    trash.put(trashed(2, 20));
    trash.put(trashed(1, 30, { title: TodoTitle.of("Second") }));

    expect(trash.page({ limit: 9 }).data).toMatchObject([{ id: idOf(1), title: "Second" }, { id: idOf(2) }]);
  });

  it("gives back a todo as it was, with the moment it was deleted, and forgets it when told", () => {
    const trash = new InMemoryTrash();
    trash.put(trashed(1, 10, { lock: "unlocked" }));
    trash.put(trashed(2, 20));

    expect(trash.find(idOf(1))?.state).toEqual(stateOf(1, { lock: "unlocked", trashedAt: 10 }));
    trash.delete(idOf(1));
    expect(trash.find(idOf(1))).toBeUndefined();
    trash.clear();
    expect(trash.size).toBe(0);
  });

  it("refuses a todo that was not moved to the trash", () => {
    expect(() => new InMemoryTrash().put(Todo.rehydrate(stateOf(1)))).toThrow("Only a todo that was moved to the trash");
  });
});
