import { MAX_PAGE_SIZE, type Page, type Todo, type TodoChange } from "@repo/contracts";
import { MAX_OVERVIEW_DAYS } from "@repo/contracts/admin";

import { ActivityLog, MAX_ACTIVITIES } from "./activity-log.js";
import { AdminService } from "./admin.service.js";
import { TodoEvents } from "./todo-events.js";
import { summarise } from "./todo-overview.js";
import { MAX_TRASHED_TODOS, TodoTrash } from "./todo-trash.js";
import { MAX_TODOS, TodosRepository } from "./todos.repository.js";
import { TodosService } from "./todos.service.js";

const DAY_MS = 86_400_000;

/** The ID of the todo with this number. */
const idOf = (index: number): string => `0b0f3f4e-6c1d-4d3a-9a53-${String(index).padStart(12, "0")}`;

/** A todo with a number in its ID. */
const todo = (index: number, changes: Partial<Todo> = {}): Todo => ({
  id: idOf(index),
  title: `Todo ${index}`,
  done: false,
  createdAt: index,
  updatedAt: index,
  ...changes,
});

const seedOf = (length: number): Todo[] => Array.from({ length }, (_, index) => todo(index));

interface Setup {
  readonly service: TodosService;
  readonly admin: AdminService;
  readonly changes: TodoChange[];
  /** Sets the time, which otherwise stands still. */
  readonly setTime: (now: number) => void;
}

/** The services on todos in memory, with the changes they announced. */
function setUp(seed: readonly Todo[]): Setup {
  let now = 1000;
  const clock = { now: (): number => now };
  const [todos, trash, activity, events] = [new TodosRepository(seed), new TodoTrash(), new ActivityLog(clock), new TodoEvents()];
  const service = new TodosService(todos, events, clock, trash, activity);
  const changes: TodoChange[] = [];
  events.changes.subscribe((change) => changes.push(change));

  return {
    service,
    admin: new AdminService(service, todos, trash, activity, events),
    changes,
    setTime: (time): void => {
      now = time;
    },
  };
}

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

describe("the trash", () => {
  it("lists the latest deleted first and reads each once, also those of one millisecond", () => {
    const { service, admin, setTime } = setUp(seedOf(5));
    for (const index of [3, 1, 2]) service.remove(idOf(index));
    setTime(2000);
    service.remove(idOf(4));

    expect(readAll((query) => admin.listTrash(query), 1).map(({ id }) => id)).toEqual([4, 1, 2, 3].map(idOf));
    expect(admin.listTrash({ limit: 1 }).data).toEqual([{ ...todo(4), deletedAt: 2000 }]);
  });

  it("drops the earliest deleted when it is full, so that deleting always works", () => {
    const { service, admin } = setUp([]);
    for (const { id, title } of seedOf(MAX_TRASHED_TODOS + 2)) {
      service.create({ id, title, done: false });
      service.remove(id);
    }

    const left = readAll((query) => admin.listTrash(query)).map(({ id }) => id);
    expect(left).toHaveLength(MAX_TRASHED_TODOS);
    expect(left).not.toContain(idOf(0));
    expect(left).not.toContain(idOf(1));
    expect(left).toContain(idOf(2));
  });

  it("keeps the later of two deleted todos with one ID, in its later place", () => {
    const { service, admin } = setUp([todo(1), todo(2)]);
    service.remove(idOf(1));
    service.create({ id: idOf(1), title: "Second", done: false });
    service.remove(idOf(1));

    expect(admin.listTrash({ limit: 9 }).data).toMatchObject([{ id: idOf(1), title: "Second" }]);
  });

  it("restores a todo as it was, and tells the open clients", () => {
    const { service, admin, changes } = setUp([todo(1, { done: true })]);
    service.remove(idOf(1));

    expect(admin.restore(idOf(1))).toEqual(todo(1, { done: true }));
    expect(service.get(idOf(1))).toEqual(todo(1, { done: true }));
    expect(admin.listTrash({ limit: 9 }).data).toEqual([]);
    expect(changes.at(-1)).toEqual({ type: "todo.created.v1", todo: todo(1, { done: true }) });
    expect(() => admin.restore(idOf(1))).toThrow("not in the trash");
  });

  it("does not restore into a full list, and keeps the todo", () => {
    const { service, admin, changes } = setUp(seedOf(MAX_TODOS));
    service.remove(idOf(0));
    service.create({ title: "Takes its place", done: false });
    const announced = changes.length;

    expect(() => admin.restore(idOf(0))).toThrow("The list is full");
    expect(admin.overview()).toMatchObject({ total: MAX_TODOS, trashed: 1 });
    expect(changes).toHaveLength(announced);

    service.remove(idOf(1));
    expect(admin.restore(idOf(0))).toEqual(todo(0));
  });

  it("does not restore over a new todo with the same ID", () => {
    const { service, admin } = setUp([todo(1)]);
    service.remove(idOf(1));
    service.create({ id: idOf(1), title: "New", done: false });

    expect(() => admin.restore(idOf(1))).toThrow("same ID");
    expect(service.get(idOf(1)).title).toBe("New");
    expect(admin.overview().trashed).toBe(1);
  });

  it("deletes a todo for good, and tells the open clients that something changed without saying what", () => {
    const { service, admin, changes } = setUp([todo(1)]);
    service.remove(idOf(1));

    expect(admin.purge(idOf(1))).toEqual({ id: idOf(1) });
    expect(changes.slice(1)).toEqual([{ type: "todos.changed.v1" }]);
    expect(() => admin.purge(idOf(1))).toThrow("not in the trash");
    expect(() => admin.restore(idOf(1))).toThrow("not in the trash");
  });
});

describe("the lock", () => {
  it("refuses every change from anyone else until it is taken off", () => {
    const { service, admin, changes } = setUp([todo(1)]);
    expect(admin.setLocked(idOf(1), true)).toEqual(todo(1, { locked: true }));

    for (const change of [
      () => service.replace(idOf(1), { title: "x", done: true }),
      () => service.update(idOf(1), { done: true }),
      () => service.remove(idOf(1)),
    ]) {
      expect(change).toThrow("This todo is locked");
    }
    expect(service.get(idOf(1))).toEqual(todo(1, { locked: true }));

    admin.setLocked(idOf(1), false);
    expect(service.update(idOf(1), { done: true })).toMatchObject({ done: true, locked: false });
    expect(changes.map(({ type }) => type)).toEqual(["todo.updated.v1", "todo.updated.v1", "todo.updated.v1"]);
  });

  it("does nothing when the todo is already so", () => {
    const { admin, changes } = setUp([todo(1)]);
    admin.setLocked(idOf(1), false);
    admin.setLocked(idOf(1), true);
    admin.setLocked(idOf(1), true);

    expect(changes).toHaveLength(1);
    expect(admin.listActivity({ limit: 9 }).data).toHaveLength(1);
    expect(() => admin.setLocked(idOf(2), true)).toThrow("does not exist");
  });
});

describe("the reset", () => {
  it("puts the seed back and announces only what differs", () => {
    const { service, admin, changes } = setUp(seedOf(4));
    service.update(idOf(0), { title: "Changed" });
    service.remove(idOf(1));
    admin.setLocked(idOf(2), true);
    service.create({ id: idOf(9), title: "Extra", done: false });
    changes.length = 0;

    expect(admin.reset()).toEqual({ total: 4 });

    expect(changes).toEqual([
      { type: "todo.removed.v1", id: idOf(9) },
      { type: "todo.updated.v1", todo: todo(0) },
      { type: "todo.created.v1", todo: todo(1) },
      { type: "todo.updated.v1", todo: todo(2) },
      { type: "todos.changed.v1" },
    ]);
    expect(admin.overview()).toMatchObject({ total: 4, locked: 0, trashed: 0 });
    expect(service.list({}, { limit: 9 }).data).toEqual([3, 2, 1, 0].map((index) => todo(index)));
    expect(admin.listActivity({ limit: 1 }).data).toMatchObject([{ action: "reset", todo: null, previous: null }]);
  });
});

describe("a reset of todos that are as they were", () => {
  it("still tells the open clients, because it empties the trash and is in the log", () => {
    const { service, admin, changes } = setUp([todo(1)]);
    service.create({ id: idOf(2), title: "Extra", done: false });
    service.remove(idOf(2));
    changes.length = 0;

    admin.reset();

    expect(changes).toEqual([{ type: "todos.changed.v1" }]);
  });
});

describe("the activity", () => {
  it("says what happened to which todo, the newest first", () => {
    const { service, admin } = setUp([]);
    service.create({ id: idOf(1), title: "One", done: false });
    service.update(idOf(1), { done: true });
    admin.setLocked(idOf(1), true);
    admin.setLocked(idOf(1), false);
    service.remove(idOf(1));
    admin.restore(idOf(1));
    service.remove(idOf(1));
    admin.purge(idOf(1));

    const entries = readAll((query) => admin.listActivity(query), 3);
    expect(entries.map(({ id, action }) => `${id} ${action}`)).toEqual([
      "8 purged",
      "7 deleted",
      "6 restored",
      "5 deleted",
      "4 unlocked",
      "3 locked",
      "2 updated",
      "1 created",
    ]);
    expect(entries.at(-2)).toMatchObject({
      at: 1000,
      todo: { title: "One", done: true },
      previous: { title: "One", done: false },
    });
  });

  it("forgets the oldest entries when it is full, and reads on where it was", () => {
    const { service, admin } = setUp([todo(1)]);
    const change = (): Todo => service.update(idOf(1), { done: true });
    for (let count = 0; count < MAX_ACTIVITIES; count += 1) change();
    const first = admin.listActivity({ limit: 2 });
    for (let count = 0; count < 3; count += 1) change();

    const next = admin.listActivity({ limit: 2, cursor: first.meta.nextCursor ?? "" });
    expect(next.data.map(({ id }) => id)).toEqual([MAX_ACTIVITIES - 2, MAX_ACTIVITIES - 3]);
    expect(readAll((query) => admin.listActivity(query)).map(({ id }) => id)).toHaveLength(MAX_ACTIVITIES);
    expect(readAll((query) => admin.listActivity(query)).at(-1)?.id).toBe(4);
  });
});

describe("summarise", () => {
  it("counts, and shares the todos out over the days they were added", () => {
    const todos = [
      todo(1, { createdAt: 3 * DAY_MS, done: true }),
      todo(2, { createdAt: DAY_MS + 1, locked: true }),
      todo(3, { createdAt: DAY_MS * 2 - 1 }),
      todo(4, { createdAt: DAY_MS, locked: false }),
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
      seedOf(MAX_OVERVIEW_DAYS + 5).map((item, index) => ({ ...item, createdAt: index * DAY_MS })),
      0,
    );
    expect(addedPerDay).toHaveLength(MAX_OVERVIEW_DAYS);
    expect(addedPerDay.at(-1)?.day).toBe((MAX_OVERVIEW_DAYS + 4) * DAY_MS);
  });
});
