import { resetTodoList } from "./todo-list.js";
import { TodoTitle } from "./todo-title.js";
import { Todo } from "./todo.js";

/** The ID of the todo with this number. */
const idOf = (index: number): string => `0b0f3f4e-6c1d-4d3a-9a53-${String(index).padStart(12, "0")}`;

/** The todo with this number, as it starts. */
const starting = (index: number): Todo =>
  Todo.rehydrate({
    id: idOf(index),
    title: TodoTitle.of(`Todo ${index}`),
    done: false,
    createdAt: index,
    updatedAt: index,
    lock: "never-locked",
    trashedAt: null,
  });

describe("resetTodoList", () => {
  it("names the removed IDs in list order, then the starting todos that differ in their order", () => {
    const edited = starting(0);
    edited.amend({ title: TodoTitle.of("Changed") }, 50);
    const locked = starting(2);
    locked.lock(50);
    const current = [edited, starting(3), locked, starting(9), starting(8)];

    const reset = resetTodoList(current, [0, 1, 2, 3].map(starting), 60);

    expect(reset.type).toBe("list-reset");
    expect(reset.at).toBe(60);
    expect(reset.removedIds).toEqual([idOf(9), idOf(8)]);
    expect(reset.changes.map(({ kind, todo }) => [kind, todo.id])).toEqual([
      ["reverted", idOf(0)],
      ["re-added", idOf(1)],
      ["reverted", idOf(2)],
    ]);
    expect(reset.changes.at(0)?.todo.title.text).toBe("Todo 0");
  });

  it("names nothing when the list is as it started, also after a todo came back from the trash", () => {
    const restored = starting(1);
    restored.moveToTrash(50);
    restored.restore(60);

    const reset = resetTodoList([starting(0), restored], [starting(0), starting(1)], 70);

    expect(reset.removedIds).toEqual([]);
    expect(reset.changes).toEqual([]);
  });

  it("names a todo that was unlocked again, because it is no longer as it started", () => {
    const unlocked = starting(0);
    unlocked.lock(50);
    unlocked.unlock(60);

    expect(resetTodoList([unlocked], [starting(0)], 70).changes).toMatchObject([{ kind: "reverted" }]);
  });
});
