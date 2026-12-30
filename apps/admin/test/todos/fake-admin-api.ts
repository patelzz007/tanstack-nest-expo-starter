import type { Todo } from "@repo/contracts";
import { type Activity, type ActivityAction, adminContract, type TrashedTodo } from "@repo/contracts/admin";

import { failure, type Handler, type ReceivedCall, success } from "../../../../packages/query/test/fake-api";
import type { FakeTodoApi } from "../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../packages/query/test/fixtures";

const { admin } = adminContract;
/** Short, so that a few entries make a second page. */
const PAGE_SIZE = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

/** One page of a list. The cursor is the number of items before the page. */
function pageOf<TItem>(
  items: readonly TItem[],
  cursor: string | null,
): { data: TItem[]; meta: { nextCursor: string | null; limit: number } } {
  const start = Number(cursor ?? "0");
  const end = start + PAGE_SIZE;
  return { data: items.slice(start, end), meta: { nextCursor: end < items.length ? String(end) : null, limit: PAGE_SIZE } };
}

/**
 * Adds the admin endpoints to a fake API of todos: the overview, the log, the trash, the locks and the reset, with the
 * events that the real one sends. It also refuses to change what is locked.
 */
export class FakeAdminApi {
  /** The latest deleted first. */
  public trash: TrashedTodo[] = [];
  /** The newest first. */
  public log: Activity[] = [];
  /** Set to refuse every admin call. */
  public refusesAdmin = false;
  private readonly answerTodos: Handler;
  private readonly seed: readonly Todo[];

  private constructor(private readonly todos: FakeTodoApi) {
    this.answerTodos = todos.handler;
    this.seed = todos.stored;
    todos.handler = (call): Response | Promise<Response> => this.respond(call);
  }

  /** Adds the endpoints to a fake API. */
  public static addTo(todos: FakeTodoApi): FakeAdminApi {
    return new FakeAdminApi(todos);
  }

  /** Puts an entry in the log. */
  public record(action: ActivityAction, about: Todo | null, previous: Todo | null = null): void {
    this.log = [{ id: this.log.length + 1, action, at: Date.now(), todo: about, previous }, ...this.log];
  }

  /** Deletes a todo as someone else does. */
  public remove(id: string): void {
    this.discard(id);
    this.todos.announce({ type: "todo.removed.v1", id });
  }

  /** Answers one call. */
  private respond(call: ReceivedCall): Response | Promise<Response> {
    const { pathname, searchParams } = new URL(call.path, "https://api.test");
    if (!pathname.startsWith("/admin/")) return this.respondToAnyone(call, pathname.replace("/todos/", ""));
    if (this.refusesAdmin) return failure("FORBIDDEN", "The key is wrong");

    const cursor = searchParams.get("cursor");
    if (pathname === "/admin/overview") return success(admin.overview, this.summarise());
    if (pathname === "/admin/activity") return success(admin.activity, pageOf(this.log, cursor));
    if (pathname === "/admin/trash") return success(admin.trash, pageOf(this.trash, cursor));
    if (this.todos.refusesChanges) return failure("CONFLICT", "The list is locked");
    if (pathname === "/admin/reset") return this.reset();

    const [, , , id = ""] = pathname.split("/");
    if (pathname.startsWith("/admin/todos/")) return this.setLocked(id, call.method === "PUT");
    return this.leaveTrash(id, call.method === "PUT");
  }

  /** Answers a call that any app may make, and writes down what it changed. */
  private async respondToAnyone(call: ReceivedCall, id: string): Promise<Response> {
    const before = this.todos.stored.find((stored) => stored.id === id);
    if (before?.locked && call.method !== "GET") return failure("CONFLICT", "This todo is locked");
    if (call.method === "DELETE" && !this.todos.refusesChanges) this.discard(id);

    const response = await this.answerTodos(call);
    const after = this.todos.stored.find((stored) => stored.id === id);
    if (before !== undefined && after !== undefined && after !== before) this.record("updated", after, before);
    return response;
  }

  /** Moves a todo to the trash. */
  private discard(id: string): void {
    for (const found of this.todos.stored.filter((stored) => stored.id === id)) {
      this.trash = [{ ...found, deletedAt: Date.now() }, ...this.trash];
      this.record("deleted", found);
    }
  }

  /** Locks or unlocks a todo. */
  private setLocked(id: string, locked: boolean): Response {
    const changed: Todo = { ...(this.todos.stored.find((stored) => stored.id === id) ?? todo(0)), locked };
    this.record(locked ? "locked" : "unlocked", changed);
    this.todos.announce({ type: "todo.updated.v1", todo: changed });
    return success(admin.lock, changed);
  }

  /** Takes a todo out of the trash, back to the list or for good. */
  private leaveTrash(id: string, isRestored: boolean): Response {
    const found = this.trash.find((trashed) => trashed.id === id);
    if (found === undefined) return failure("NOT_FOUND", "This todo is not in the trash");

    const { deletedAt: _deletedAt, ...restored } = found;
    this.trash = this.trash.filter((trashed) => trashed !== found);
    this.record(isRestored ? "restored" : "purged", restored);
    if (!isRestored) return success(admin.purge, { id });

    this.todos.announce({ type: "todo.created.v1", todo: restored });
    return success(admin.restore, restored);
  }

  /** Puts the first todos back. */
  private reset(): Response {
    for (const { id } of this.todos.stored) this.todos.announce({ type: "todo.removed.v1", id });
    for (const first of this.seed) this.todos.announce({ type: "todo.created.v1", todo: first });
    this.trash = [];
    this.record("reset", null);
    return success(admin.reset, { total: this.seed.length });
  }

  /** The numbers about all todos. */
  private summarise(): Parameters<typeof success<typeof admin.overview>>[1] {
    const { stored } = this.todos;
    const done = stored.filter((one) => one.done).length;
    const days = new Map<number, number>();
    for (const { createdAt } of stored) {
      const day = createdAt - (createdAt % DAY_MS);
      days.set(day, (days.get(day) ?? 0) + 1);
    }
    return {
      total: stored.length,
      open: stored.length - done,
      done,
      locked: stored.filter(({ locked }) => locked).length,
      trashed: this.trash.length,
      completionRate: stored.length === 0 ? 0 : done / stored.length,
      addedPerDay: [...days].map(([day, count]) => ({ day, count })).toSorted((a, b) => a.day - b.day),
    };
  }
}
