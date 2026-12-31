import type { GridFilterGroup, GridSelectionScope } from "@repo/contracts";

import {
  gridIdOf,
  gridTodoOf,
  startTodoGridUseCases,
  type TodoGridUseCases,
} from "../../../../test/support/todo-grid-use-cases.js";
import { stateOf } from "../../../../test/support/todo-use-cases.js";
import { Todo } from "../domain/todo.js";
import { BulkRemoveTodosCommand } from "./commands/bulk-remove-todos.js";
import { BulkUpdateTodosCommand } from "./commands/bulk-update-todos.js";
import { TodoNotFoundError } from "./todo-errors.js";
import { changeAll } from "./todo-selection.js";

let app: TodoGridUseCases;

/** Starts the use cases with todos 1 to 5, the fourth done and the fifth locked. */
async function start(): Promise<TodoGridUseCases> {
  app = await startTodoGridUseCases([
    gridTodoOf(1),
    gridTodoOf(2),
    gridTodoOf(3, { title: "Buy milk" }),
    gridTodoOf(4, { done: true }),
    gridTodoOf(5, { locked: true }),
  ]);
  return app;
}

afterEach(async () => {
  await app.close();
});

const open: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "done", operator: "eq", value: false }],
};
/** Everything matching `filter` and `search`, less `excluded`, with the count the person confirmed. */
const allMatching = (expectedCount: number, excluded: string[] = [], search = ""): GridSelectionScope => ({
  kind: "all-matching",
  match: { filter: open, search },
  excluded,
  expectedCount,
});

describe("completing many todos", () => {
  it("completes the picked todos, stores them and announces each change, the last write winning", async () => {
    const { commands, list, changes } = await start();
    const outcome = await commands.execute(
      new BulkUpdateTodosCommand({ kind: "explicit", ids: [gridIdOf(1), gridIdOf(4)] }, { done: true }),
    );

    expect(outcome).toEqual({ kind: "applied", affected: 2 });
    expect(list.byId(gridIdOf(1))).toMatchObject({ done: true, updatedAt: 5000 });
    expect(list.byId(gridIdOf(4))).toMatchObject({ done: true, updatedAt: 5000 });
    expect(changes.map((change) => change.type)).toEqual(["todo.updated.v1", "todo.updated.v1"]);
  });

  it("completes everything the query matches, less the excluded todos, read when the command runs", async () => {
    const { commands, list, selections } = await start();
    const outcome = await commands.execute(new BulkUpdateTodosCommand(allMatching(1, [gridIdOf(1)], "todo 2"), { done: true }));

    expect(outcome).toEqual({ kind: "applied", affected: 1 });
    expect(list.byId(gridIdOf(2))?.done).toBe(true);
    expect(list.byId(gridIdOf(1))?.done).toBe(false);
    expect(selections()).toBe(1);
  });

  it("changes nothing and reports a conflict when another number of todos matches than the person confirmed", async () => {
    const { commands, list, changes } = await start();
    // Todos 1, 2, 3 and 5 are open; the person saw three.
    const outcome = await commands.execute(new BulkUpdateTodosCommand(allMatching(3), { done: true }));

    expect(outcome).toEqual({ kind: "conflict", expectedCount: 3, actualCount: 4, issues: [] });
    expect(list.snapshot().filter(({ done }) => done)).toHaveLength(1);
    expect(changes).toEqual([]);
  });

  it("changes nothing and names the picked todos that are gone", async () => {
    const { commands, changes } = await start();
    const outcome = await commands.execute(
      new BulkUpdateTodosCommand({ kind: "explicit", ids: [gridIdOf(1), gridIdOf(9)] }, { done: true }),
    );

    expect(outcome).toEqual({
      kind: "conflict",
      expectedCount: 2,
      actualCount: 1,
      issues: [{ rowId: gridIdOf(9), columnId: null, message: "This todo no longer exists" }],
    });
    expect(changes).toEqual([]);
  });

  it("rejects the whole change when one of the todos is locked, and names it", async () => {
    const { commands, list, changes } = await start();
    const outcome = await commands.execute(new BulkUpdateTodosCommand(allMatching(4), { done: true }));

    expect(outcome).toEqual({
      kind: "rejected",
      reason: "1 of the 4 todos cannot be changed, so none was",
      issues: [{ rowId: gridIdOf(5), columnId: null, message: "This todo is locked, so it cannot be changed or deleted" }],
    });
    expect(list.byId(gridIdOf(1))?.done).toBe(false);
    expect(changes).toEqual([]);
  });
});

describe("removing many todos", () => {
  it("moves the picked todos to the trash and announces each", async () => {
    const { commands, list, trash, changes } = await start();
    const outcome = await commands.execute(new BulkRemoveTodosCommand({ kind: "explicit", ids: [gridIdOf(2), gridIdOf(3)] }));

    expect(outcome).toEqual({ kind: "applied", affected: 2 });
    expect(list.byId(gridIdOf(2))).toBeUndefined();
    expect(trash.find(gridIdOf(3))?.state.trashedAt).toBe(5000);
    expect(changes).toEqual([
      { type: "todo.removed.v1", id: gridIdOf(2) },
      { type: "todo.removed.v1", id: gridIdOf(3) },
    ]);
  });

  it("removes everything matching, and refuses a conflict or a locked todo without removing any", async () => {
    const { commands, list } = await start();

    expect(await commands.execute(new BulkRemoveTodosCommand(allMatching(9)))).toMatchObject({
      kind: "conflict",
      actualCount: 4,
    });
    expect(await commands.execute(new BulkRemoveTodosCommand(allMatching(4)))).toMatchObject({ kind: "rejected" });
    expect(list.snapshot()).toHaveLength(5);
    expect(await commands.execute(new BulkRemoveTodosCommand(allMatching(3, [gridIdOf(5)])))).toEqual({
      kind: "applied",
      affected: 3,
    });
    expect(list.snapshot().map(({ id }) => id)).toEqual([gridIdOf(4), gridIdOf(5)]);
  });
});

/** A change that fails for another reason than a rule of a todo. */
const fails = (): void => {
  throw new TodoNotFoundError();
};

describe("changeAll", () => {
  it("lets an error that is not a rule of a todo through", () => {
    expect(() => changeAll([Todo.rehydrate(stateOf(1))], fails)).toThrow(TodoNotFoundError);
  });
});
