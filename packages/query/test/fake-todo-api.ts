import {
  compareTodosBy,
  contract,
  CreateTodoSchema,
  DEFAULT_TODO_ORDER,
  DEFAULT_TODO_SORT,
  type GridQuery,
  type JsonValue,
  lastPageNumber,
  type Page,
  ReplaceTodoSchema,
  type Todo,
  type TodoChange,
  TodoFiltersSchema,
  TodoPageQuerySchema,
  UpdateTodoSchema,
} from "@repo/contracts";

import { FakeApi, failure, type ReceivedCall, success } from "./fake-api.ts";
import { FakeStream } from "./fake-stream.ts";
import { TodoGridEndpoints } from "./fake-todo-grid.ts";

const { todos } = contract;
const PAGE_SIZE = 2;

/**
 * The API's todos in memory: newest first, two to a page unless a numbered page is asked for, and the grid's endpoints
 * (`gridContract.todoGrid`) over the same todos. It answers as the contract says, so the client cannot tell.
 */
export class FakeTodoApi extends FakeApi {
  /** The live streams that were opened. */
  public readonly streams: FakeStream[] = [];
  /** Set to refuse every change. */
  public refusesChanges = false;
  private readonly todos: Map<string, Todo>;
  private readonly grid: TodoGridEndpoints;

  public constructor(seed: readonly Todo[]) {
    super((call): Response | Promise<Response> => (TodoGridEndpoints.serves(call) ? this.grid.answer(call) : this.respond(call)));
    this.todos = new Map(seed.map((todo): [string, Todo] => [todo.id, todo]));
    this.grid = new TodoGridEndpoints(this);
  }

  /** Every grid query the API was asked, in order. */
  public get gridQueries(): readonly GridQuery[] {
    return this.grid.gridQueries;
  }

  /** The todos as the server has them, newest first. */
  public get stored(): Todo[] {
    return [...this.todos.values()].toSorted((a, b): number => b.createdAt - a.createdAt);
  }

  /** Changes a todo behind the client's back, as another client does, and announces it. */
  public announce(change: TodoChange): void {
    if (change.type === "todo.removed.v1") this.todos.delete(change.id);
    else if (change.type !== "todos.changed.v1") this.todos.set(change.todo.id, change.todo);
    this.streams.at(-1)?.send(change);
  }

  /** Answers one call. */
  private respond({ method, path, body }: ReceivedCall): Response {
    const url = new URL(path, "https://api.test");
    if (url.pathname === "/todos/changes") return this.openStream();
    if (url.pathname === "/todos/search") return success(todos.search, this.findPage(url.searchParams, body));
    if (method === "GET" && url.pathname === "/todos") return success(todos.list, this.findPage(url.searchParams, {}));

    const id = url.pathname.replace("/todos/", "");
    const found = this.todos.get(id);
    if (method === "GET") return found === undefined ? failure("NOT_FOUND") : success(todos.byId, found);
    if (this.refusesChanges) return failure("CONFLICT", "The list is locked");
    if (method === "POST") return success(todos.create, this.create(body));
    if (found === undefined) return failure("NOT_FOUND");
    if (method === "DELETE") {
      this.todos.delete(id);
      return success(todos.remove, { id });
    }

    const changes = method === "PUT" ? ReplaceTodoSchema.parse(body) : UpdateTodoSchema.parse(body);
    const changed: Todo = { ...found, ...changes, updatedAt: 1000 };
    this.todos.set(id, changed);
    return success(todos.update, changed);
  }

  /** Adds a todo that is newer than all others. */
  private create(body: JsonValue | undefined): Todo {
    const { id = crypto.randomUUID(), ...content } = CreateTodoSchema.parse(body);
    const created: Todo = { id, ...content, createdAt: Date.now(), updatedAt: Date.now() };
    this.todos.set(id, created);
    return created;
  }

  /** One page of the todos that match. The cursor is the number of todos before the page. */
  private findPage(query: URLSearchParams, body: JsonValue | undefined): Page<Todo> {
    const { text = "", done } = TodoFiltersSchema.parse(body);
    const matching = this.stored.filter(
      (todo): boolean => todo.title.toLowerCase().includes(text.toLowerCase()) && (done === undefined || todo.done === done),
    );
    const parsed = TodoPageQuerySchema.parse(Object.fromEntries(query));
    const { page, limit, sort = DEFAULT_TODO_SORT, order = DEFAULT_TODO_ORDER } = parsed;
    if (page !== undefined) {
      const first = (Math.min(page, lastPageNumber(matching.length, limit)) - 1) * limit;
      const data = matching.toSorted(compareTodosBy(sort, order)).slice(first, first + limit);
      return { data, meta: { nextCursor: null, limit, total: matching.length } };
    }

    const start = Number(parsed.cursor ?? "0");
    const end = start + PAGE_SIZE;
    return {
      data: matching.slice(start, end),
      meta: { nextCursor: end < matching.length ? String(end) : null, limit: PAGE_SIZE },
    };
  }

  /** Opens a live stream. */
  private openStream(): Response {
    const stream = new FakeStream();
    this.streams.push(stream);
    return stream.response;
  }
}
