import type { Command } from "@nestjs/cqrs";
import type { Todo as TodoView } from "@repo/contracts";

import { idOf, startTodoUseCases, stateOf, type TodoUseCases } from "../../../../test/support/todo-use-cases.js";
import { TodoInTrashError, TodoLockedError } from "../domain/todo-errors.js";
import type { TodoLock } from "../domain/todo-state.js";
import { CreateTodoCommand } from "./commands/create-todo.js";
import { LockTodoCommand } from "./commands/lock-todo.js";
import { PurgeTodoCommand } from "./commands/purge-todo.js";
import { RemoveTodoCommand } from "./commands/remove-todo.js";
import { ReplaceTodoCommand } from "./commands/replace-todo.js";
import { ResetTodosCommand } from "./commands/reset-todos.js";
import { RestoreTodoCommand } from "./commands/restore-todo.js";
import { UnlockTodoCommand } from "./commands/unlock-todo.js";
import { UpdateTodoCommand } from "./commands/update-todo.js";
import {
  TodoIdInUseError,
  TodoIdTakenError,
  TodoListFullError,
  TodoNotFoundError,
  TodoNotTrashedError,
  TodoUseCaseError,
} from "./todo-errors.js";
import { toTodoView } from "./todo-view.js";

let app: TodoUseCases;

/** Starts the use cases with these todos on the list. */
async function start(starting = [stateOf(1)], capacity = 1000): Promise<TodoUseCases> {
  app = await startTodoUseCases({ starting, capacity });
  return app;
}

afterEach(async () => {
  await app.close();
});

describe("creating a todo", () => {
  it("stores it under a new ID, writes it in the log and announces it", async () => {
    const { commands, list, activity, changes } = await start([]);
    const todo = await commands.execute(new CreateTodoCommand({ title: "Mine", done: false }));

    expect(todo).toEqual({ id: idOf(101), title: "Mine", done: false, createdAt: 1000, updatedAt: 1000 });
    expect(list.viewOf(todo.id)).toEqual(todo);
    expect(activity).toEqual([
      { action: "created", at: 1000, todo: { id: todo.id, title: "Mine", done: false }, previous: null },
    ]);
    expect(changes).toEqual([{ type: "todo.created.v1", todo }]);
  });

  it("uses the ID the caller chose, and refuses one that is taken before a full list", async () => {
    const { commands, changes } = await start([stateOf(1)], 1);

    await expect(commands.execute(new CreateTodoCommand({ id: idOf(1), title: "Again", done: true }))).rejects.toThrow(
      TodoIdTakenError,
    );
    await expect(commands.execute(new CreateTodoCommand({ id: idOf(2), title: "More", done: true }))).rejects.toThrow(
      TodoListFullError,
    );
    expect(changes).toEqual([]);
  });

  it("has room again after a removal", async () => {
    const { commands } = await start([stateOf(1)], 1);
    await commands.execute(new RemoveTodoCommand(idOf(1)));

    expect(await commands.execute(new CreateTodoCommand({ id: idOf(2), title: "More", done: true }))).toMatchObject({
      id: idOf(2),
      done: true,
    });
  });
});

describe("changing a todo", () => {
  it("replaces it as a whole, and logs what it was before", async () => {
    const { commands, activity, changes, setTime } = await start();
    setTime(2000);
    const todo = await commands.execute(new ReplaceTodoCommand(idOf(1), { title: "Put", done: true }));

    expect(todo).toEqual({ ...toTodoView(stateOf(1)), title: "Put", done: true, updatedAt: 2000 });
    expect(activity).toEqual([
      {
        action: "updated",
        at: 2000,
        todo: { id: idOf(1), title: "Put", done: true },
        previous: { title: "Todo 1", done: false },
      },
    ]);
    expect(changes).toEqual([{ type: "todo.updated.v1", todo }]);
  });

  it("changes only the fields that were sent", async () => {
    const { commands, list } = await start();
    await commands.execute(new UpdateTodoCommand(idOf(1), { done: true }));
    const renamed = await commands.execute(new UpdateTodoCommand(idOf(1), { title: "Renamed" }));

    expect(renamed).toMatchObject({ title: "Renamed", done: true });
    expect(list.viewOf(idOf(1))).toEqual(renamed);
  });

  it("reports a todo that is not on the list", async () => {
    const { commands } = await start();

    for (const command of [
      new ReplaceTodoCommand(idOf(9), { title: "x", done: true }),
      new UpdateTodoCommand(idOf(9), { done: true }),
      new RemoveTodoCommand(idOf(9)),
      new LockTodoCommand(idOf(9)),
      new UnlockTodoCommand(idOf(9)),
    ]) {
      await expect(commands.execute(command)).rejects.toThrow(TodoNotFoundError);
    }
  });
});

describe("the lock", () => {
  it("refuses every change from anyone else until it is taken off", async () => {
    const { commands, list, changes, activity } = await start();
    expect(await commands.execute(new LockTodoCommand(idOf(1)))).toEqual({ ...toTodoView(stateOf(1)), locked: true });

    for (const command of [
      new ReplaceTodoCommand(idOf(1), { title: "x", done: true }),
      new UpdateTodoCommand(idOf(1), { done: true }),
      new RemoveTodoCommand(idOf(1)),
    ]) {
      await expect(commands.execute(command)).rejects.toThrow(TodoLockedError);
    }
    expect(list.viewOf(idOf(1))).toEqual({ ...toTodoView(stateOf(1)), locked: true });

    await commands.execute(new UnlockTodoCommand(idOf(1)));
    expect(await commands.execute(new UpdateTodoCommand(idOf(1), { done: true }))).toMatchObject({ done: true, locked: false });
    expect(changes.map(({ type }) => type)).toEqual(["todo.updated.v1", "todo.updated.v1", "todo.updated.v1"]);
    expect(activity.map(({ action }) => action)).toEqual(["locked", "unlocked", "updated"]);
  });

  it("does nothing when the todo is already so", async () => {
    const { commands, changes, activity } = await start();
    await commands.execute(new UnlockTodoCommand(idOf(1)));
    await commands.execute(new LockTodoCommand(idOf(1)));
    await commands.execute(new LockTodoCommand(idOf(1)));

    expect(changes).toHaveLength(1);
    expect(activity).toHaveLength(1);
  });

  it("is not stored again when nothing changed, and answers as when it was", async () => {
    const { commands, list } = await start([stateOf(1), stateOf(2, { lock: "locked" })]);
    const save = vi.spyOn(list, "save");

    expect(await commands.execute(new UnlockTodoCommand(idOf(1)))).toEqual(toTodoView(stateOf(1)));
    expect(await commands.execute(new LockTodoCommand(idOf(2)))).toEqual(toTodoView(stateOf(2, { lock: "locked" })));
    expect(save).not.toHaveBeenCalled();

    const locked = await commands.execute(new LockTodoCommand(idOf(1)));
    expect(await commands.execute(new LockTodoCommand(idOf(1)))).toEqual(locked);
    const unlocked = await commands.execute(new UnlockTodoCommand(idOf(2)));
    expect(await commands.execute(new UnlockTodoCommand(idOf(2)))).toEqual(unlocked);
    expect(save).toHaveBeenCalledTimes(2);
  });
});

describe("the trash", () => {
  it("takes a todo off the list into the trash, and tells the stream it is gone", async () => {
    const { commands, list, trash, changes, activity, setTime } = await start();
    setTime(3000);

    expect(await commands.execute(new RemoveTodoCommand(idOf(1)))).toEqual({ id: idOf(1) });
    expect(list.find(idOf(1))).toBeUndefined();
    expect(trash.find(idOf(1))?.state.trashedAt).toBe(3000);
    expect(changes).toEqual([{ type: "todo.removed.v1", id: idOf(1) }]);
    expect(activity).toMatchObject([{ action: "deleted", at: 3000, todo: { id: idOf(1), title: "Todo 1" } }]);
    await expect(commands.execute(new RemoveTodoCommand(idOf(1)))).rejects.toThrow(TodoNotFoundError);
  });

  it("restores a todo as it was, and tells the stream", async () => {
    const { commands, list, trash, changes } = await start([stateOf(1, { done: true, lock: "unlocked" })]);
    await commands.execute(new RemoveTodoCommand(idOf(1)));

    const restored = await commands.execute(new RestoreTodoCommand(idOf(1)));
    expect(restored).toEqual(toTodoView(stateOf(1, { done: true, lock: "unlocked" })));
    expect(list.viewOf(idOf(1))).toEqual(restored);
    expect(trash.todos.size).toBe(0);
    expect(changes.at(-1)).toEqual({ type: "todo.created.v1", todo: restored });
    await expect(commands.execute(new RestoreTodoCommand(idOf(1)))).rejects.toThrow(TodoNotTrashedError);
  });

  it("does not restore over a new todo with the same ID, nor into a full list, and keeps the todo", async () => {
    const { commands, list, trash, changes } = await start([stateOf(1), stateOf(2)], 2);
    await commands.execute(new RemoveTodoCommand(idOf(1)));
    await commands.execute(new CreateTodoCommand({ id: idOf(1), title: "New", done: false }));
    await commands.execute(new RemoveTodoCommand(idOf(2)));
    await commands.execute(new CreateTodoCommand({ id: idOf(3), title: "Takes its place", done: false }));
    const announced = changes.length;

    await expect(commands.execute(new RestoreTodoCommand(idOf(1)))).rejects.toThrow(TodoIdInUseError);
    await expect(commands.execute(new RestoreTodoCommand(idOf(2)))).rejects.toThrow(TodoListFullError);
    expect(list.viewOf(idOf(1))?.title).toBe("New");
    expect(trash.todos.size).toBe(2);
    expect(changes).toHaveLength(announced);
  });

  it("deletes a todo for good, and tells the stream only that something changed", async () => {
    const { commands, trash, changes, activity } = await start();
    await commands.execute(new RemoveTodoCommand(idOf(1)));

    expect(await commands.execute(new PurgeTodoCommand(idOf(1)))).toEqual({ id: idOf(1) });
    expect(trash.todos.size).toBe(0);
    expect(changes.at(-1)).toEqual({ type: "todos.changed.v1" });
    expect(activity.at(-1)).toMatchObject({ action: "purged", todo: { title: "Todo 1" } });
    await expect(commands.execute(new PurgeTodoCommand(idOf(1)))).rejects.toThrow(TodoNotTrashedError);
  });

  it("is out of reach of the commands for the list, and keeps its todos to their rules", async () => {
    const { commands, trash } = await start();
    await commands.execute(new RemoveTodoCommand(idOf(1)));

    await expect(commands.execute(new LockTodoCommand(idOf(1)))).rejects.toThrow(TodoNotFoundError);
    expect(() => trash.find(idOf(1))?.lock(1)).toThrow(TodoInTrashError);
  });
});

describe("the reset", () => {
  it("puts the starting todos back, empties the trash, and announces only what differs", async () => {
    const { commands, list, trash, changes, activity } = await start([0, 1, 2, 3].map((index) => stateOf(index)));
    await commands.execute(new UpdateTodoCommand(idOf(0), { title: "Changed" }));
    await commands.execute(new RemoveTodoCommand(idOf(1)));
    await commands.execute(new LockTodoCommand(idOf(2)));
    await commands.execute(new CreateTodoCommand({ id: idOf(9), title: "Extra", done: false }));
    changes.length = 0;

    expect(await commands.execute(new ResetTodosCommand())).toEqual({ total: 4 });

    expect(changes).toEqual([
      { type: "todo.removed.v1", id: idOf(9) },
      { type: "todo.updated.v1", todo: toTodoView(stateOf(0)) },
      { type: "todo.created.v1", todo: toTodoView(stateOf(1)) },
      { type: "todo.updated.v1", todo: toTodoView(stateOf(2)) },
      { type: "todos.changed.v1" },
    ]);
    expect([...list.todos.keys()]).toEqual([0, 1, 2, 3].map(idOf));
    expect(trash.todos.size).toBe(0);
    expect(activity.at(-1)).toEqual({ action: "reset", at: 1000, todo: null, previous: null });
  });

  it("still tells the stream when no todo changed, because it empties the trash and is in the log", async () => {
    const { commands, changes } = await start();
    await commands.execute(new CreateTodoCommand({ id: idOf(2), title: "Extra", done: false }));
    await commands.execute(new RemoveTodoCommand(idOf(2)));
    changes.length = 0;

    await commands.execute(new ResetTodosCommand());

    expect(changes).toEqual([{ type: "todos.changed.v1" }]);
  });
});

describe("storing a change", () => {
  // The fakes hand out a new aggregate on every read, so a handler that changed a todo but did not save it fails here.
  it.each<{ name: string; lock: TodoLock; command: () => Command<TodoView> }>([
    { name: "a new todo", lock: "never-locked", command: () => new CreateTodoCommand({ id: idOf(2), title: "New", done: true }) },
    {
      name: "a replaced todo",
      lock: "never-locked",
      command: () => new ReplaceTodoCommand(idOf(1), { title: "Put", done: true }),
    },
    { name: "an updated todo", lock: "never-locked", command: () => new UpdateTodoCommand(idOf(1), { done: true }) },
    { name: "a locked todo", lock: "never-locked", command: () => new LockTodoCommand(idOf(1)) },
    { name: "an unlocked todo", lock: "locked", command: () => new UnlockTodoCommand(idOf(1)) },
  ])("keeps $name on the list as the command answered it", async ({ lock, command }) => {
    const { commands, list } = await start([stateOf(1, { lock })]);
    const todo = await commands.execute(command());

    expect(list.viewOf(todo.id)).toEqual(todo);
    expect(list.find(todo.id)).not.toBe(list.find(todo.id));
  });
});

describe("the side effects of a change", () => {
  it("are done when the command answers, and the log is written before the stream announces", async () => {
    const { commands, sideEffects } = await start([stateOf(1), stateOf(2)]);
    await commands.execute(new UpdateTodoCommand(idOf(1), { done: true }));
    expect(sideEffects).toEqual(["logged", "announced"]);

    sideEffects.length = 0;
    await commands.execute(new ResetTodosCommand());
    expect(sideEffects).toEqual(["logged", "announced", "announced"]);
  });
});

describe("the failures", () => {
  it("name what went wrong", () => {
    const errors = [
      new TodoNotFoundError(),
      new TodoNotTrashedError(),
      new TodoIdTakenError(),
      new TodoListFullError(),
      new TodoIdInUseError(),
    ];

    expect(errors.every((error) => error instanceof TodoUseCaseError && error.name === "TodoUseCaseError")).toBe(true);
    expect(errors.map(({ failure }) => failure)).toEqual(["not-found", "not-in-trash", "id-taken", "list-full", "id-in-use"]);
  });
});
