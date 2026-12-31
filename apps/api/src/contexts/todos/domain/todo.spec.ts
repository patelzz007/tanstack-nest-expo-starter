import { TodoInTrashError, TodoLockedError, TodoNotInTrashError, TodoRuleError } from "./todo-errors.js";
import { isSameState, type TodoState } from "./todo-state.js";
import { TodoTitle } from "./todo-title.js";
import { Todo } from "./todo.js";

const ID = "0b0f3f4e-6c1d-4d3a-9a53-000000000001";
const title = (text: string): TodoTitle => TodoTitle.of(text);

/** A todo on the list, made at moment 10, that has no events left. */
function stored(changes: Partial<TodoState> = {}): Todo {
  return Todo.rehydrate({
    id: ID,
    title: title("Buy milk"),
    done: false,
    createdAt: 10,
    updatedAt: 10,
    lock: "never-locked",
    trashedAt: null,
    ...changes,
  });
}

/** The types of the events a todo has, which empties its list. */
const eventTypes = (todo: Todo): string[] => todo.pullEvents().map(({ type }) => type);

describe("a new todo", () => {
  it("is on the list, unlocked and unchanged since it was made", () => {
    const todo = Todo.create(ID, { title: title("Buy milk"), done: true }, 5);

    expect(todo.id).toBe(ID);
    expect(todo.state).toMatchObject({ done: true, createdAt: 5, updatedAt: 5, lock: "never-locked", trashedAt: null });
    expect(todo.state.title.text).toBe("Buy milk");
    expect(todo.pullEvents()).toEqual([{ type: "created", todo: todo.state, at: 5 }]);
    expect(todo.pullEvents()).toEqual([]);
  });

  it("has no events when it was only read back", () => {
    expect(stored().pullEvents()).toEqual([]);
  });
});

describe("changing a todo", () => {
  it("replaces the content, keeps when it was made, and says what it was before", () => {
    const todo = stored();
    const before = todo.state;
    todo.replace({ title: title("Buy oat milk"), done: true }, 20);

    expect(todo.state).toMatchObject({ done: true, createdAt: 10, updatedAt: 20 });
    expect(todo.state.title.text).toBe("Buy oat milk");
    expect(todo.pullEvents()).toEqual([{ type: "edited", todo: todo.state, previous: before, at: 20 }]);
  });

  it("changes only what is given, and counts a change to the same values", () => {
    const todo = stored();
    todo.amend({ done: true }, 20);
    todo.amend({ title: title("Renamed") }, 30);
    todo.amend({}, 40);

    expect(todo.state).toMatchObject({ done: true, updatedAt: 40 });
    expect(todo.state.title.text).toBe("Renamed");
    expect(eventTypes(todo)).toEqual(["edited", "edited", "edited"]);
  });

  it("is refused while it is locked, and nothing changes", () => {
    const todo = stored({ lock: "locked" });
    const before = todo.state;

    expect(() => todo.replace({ title: title("x"), done: true }, 20)).toThrow(TodoLockedError);
    expect(() => todo.amend({ done: true }, 20)).toThrow("This todo is locked");
    expect(() => todo.moveToTrash(20)).toThrow(TodoLockedError);
    expect(todo.state).toBe(before);
    expect(todo.pullEvents()).toEqual([]);
  });

  it("is allowed again once it is unlocked", () => {
    const todo = stored({ lock: "unlocked" });
    todo.amend({ done: true }, 20);

    expect(todo.state).toMatchObject({ done: true, lock: "unlocked" });
  });
});

describe("the lock", () => {
  it("keeps the content and when it last changed", () => {
    const todo = stored();
    todo.lock(20);

    expect(todo.state).toMatchObject({ lock: "locked", updatedAt: 10 });
    expect(todo.pullEvents()).toEqual([{ type: "locked", todo: todo.state, at: 20 }]);

    todo.unlock(30);
    expect(todo.state).toMatchObject({ lock: "unlocked", updatedAt: 10 });
    expect(todo.pullEvents()).toEqual([{ type: "unlocked", todo: todo.state, at: 30 }]);
  });

  it("changes nothing when the todo is already so", () => {
    const locked = stored({ lock: "locked" });
    locked.lock(20);
    const neverLocked = stored();
    neverLocked.unlock(20);
    const unlocked = stored({ lock: "unlocked" });
    unlocked.unlock(20);

    expect([locked, neverLocked, unlocked].flatMap((todo) => todo.pullEvents())).toEqual([]);
    expect(neverLocked.state.lock).toBe("never-locked");
  });
});

describe("the trash", () => {
  it("takes a todo off the list and gives it back as it was", () => {
    const todo = stored({ lock: "unlocked", done: true });
    const before = todo.state;
    todo.moveToTrash(20);

    expect(todo.state).toEqual({ ...before, trashedAt: 20 });

    todo.restore(30);
    expect(todo.state).toEqual(before);
    expect(eventTypes(todo)).toEqual(["moved-to-trash", "restored"]);
  });

  it("deletes a todo in it for good, leaving how it was last", () => {
    const todo = stored({ trashedAt: 20 });
    todo.purge(30);

    expect(todo.pullEvents()).toEqual([{ type: "purged", todo: todo.state, at: 30 }]);
  });

  it("holds a todo to its rules: nothing in it changes, and nothing outside it is restored or purged", () => {
    const trashed = stored({ trashedAt: 20 });
    for (const change of [
      () => trashed.replace({ title: title("x"), done: true }, 30),
      () => trashed.lock(30),
      () => trashed.unlock(30),
      () => trashed.moveToTrash(30),
    ]) {
      expect(change).toThrow(TodoInTrashError);
    }

    const onList = stored();
    expect(() => onList.restore(30)).toThrow(TodoNotInTrashError);
    expect(() => onList.purge(30)).toThrow(TodoNotInTrashError);
    expect([...trashed.pullEvents(), ...onList.pullEvents()]).toEqual([]);
  });

  it("names the rule that was broken", () => {
    const errors = [new TodoLockedError(), new TodoInTrashError(), new TodoNotInTrashError()];

    expect(errors.every((error) => error instanceof TodoRuleError)).toBe(true);
    expect(errors.map(({ rule }) => rule)).toEqual(["locked", "in-trash", "not-in-trash"]);
    expect(errors.map(({ name }) => name)).toEqual(["TodoRuleError", "TodoRuleError", "TodoRuleError"]);
  });
});

describe("isSameState", () => {
  const base = stored().state;

  it("is true only when every field is the same", () => {
    expect(isSameState(base, { ...base, title: title("Buy milk") })).toBe(true);
    expect(stored().isSameAs(stored())).toBe(true);
  });

  it.each<Partial<TodoState>>([
    { id: "0b0f3f4e-6c1d-4d3a-9a53-000000000002" },
    { title: TodoTitle.of("Other") },
    { done: true },
    { createdAt: 11 },
    { updatedAt: 11 },
    { lock: "unlocked" },
    { trashedAt: 11 },
  ])("is false when one field differs: %o", (change) => {
    expect(isSameState(base, { ...base, ...change })).toBe(false);
  });
});
