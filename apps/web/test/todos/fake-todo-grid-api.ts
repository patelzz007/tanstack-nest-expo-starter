// The grid's endpoints for the fake todos API (#51): a page of a grid query, its counts, the CSV export and the bulk
// changes. They run a query with the query domain, as the API does, so the client cannot tell. A bulk change is
// announced on the live stream, as the API announces every change.

import {
  GridExportRequestSchema,
  GridFacetRequestSchema,
  gridContract,
  type GridQuery,
  GridQuerySchema,
  type GridSelectionScope,
  type JsonValue,
  type Todo,
  TodoBulkRemoveSchema,
  TodoBulkUpdateSchema,
} from "@repo/contracts";
import {
  createArrayGridFacetPort,
  createArrayGridQueryPort,
  createGridFieldCatalog,
  createMemoryGridWarnings,
  type GridFieldCatalog,
} from "@repo/ui-kit-logic";

import { failure, type ReceivedCall, success } from "../../../../packages/query/test/fake-api";
import type { FakeTodoApi } from "../../../../packages/query/test/fake-todo-api";
import { DemoApi } from "../../../../packages/query/test/stub-api";

const { todoGrid } = gridContract;

/** The fields of a todo, as the API's grid catalogue has them. */
function catalogOf(): GridFieldCatalog<Todo> {
  return createGridFieldCatalog<Todo>(
    [
      { id: "title", kind: "text", label: "Title", read: (todo: Todo): string => todo.title, searchable: true },
      { id: "done", kind: "boolean", label: "Done", read: (todo: Todo): boolean => todo.done },
      { id: "locked", kind: "boolean", label: "Locked", read: (todo: Todo): boolean => todo.locked ?? false },
      { id: "createdAt", kind: "instant", label: "Added", read: (todo: Todo): number => todo.createdAt },
      { id: "updatedAt", kind: "instant", label: "Last changed", read: (todo: Todo): number => todo.updatedAt },
    ],
    createMemoryGridWarnings(),
  );
}

/** The grid's endpoints over the todos of a fake API. */
export class TodoGridEndpoints {
  /** Every grid query the API was asked, in order. */
  public readonly gridQueries: GridQuery[] = [];

  public constructor(private readonly server: FakeTodoApi) {}

  /** Answers a call of the grid's endpoints. */
  public async answer({ path, body }: ReceivedCall): Promise<Response> {
    const { pathname } = new URL(path, "https://api.test");
    const catalog = catalogOf();
    const { stored } = this.server;
    if (pathname === "/todos/grid") {
      const query = GridQuerySchema.parse(body);
      this.gridQueries.push(query);
      const loaded = await createArrayGridQueryPort(stored, { catalog }).load(query, {});
      return loaded.ok ? success(todoGrid.page, loaded.value) : failure("VALIDATION_FAILED", loaded.error.message);
    }
    if (pathname === "/todos/grid/facets") {
      const counted = await createArrayGridFacetPort(stored, catalog, createMemoryGridWarnings()).facets(
        GridFacetRequestSchema.parse(body),
        {},
      );
      return counted.ok ? success(todoGrid.facets, counted.value) : failure("VALIDATION_FAILED");
    }
    if (pathname === "/todos/grid/export") {
      const { columns } = GridExportRequestSchema.parse(body);
      const lines = [columns.map(({ header }) => header).join(","), ...stored.map((todo: Todo): string => todo.title)];
      return new Response(lines.join("\n"), { headers: { "content-type": "text/csv" } });
    }
    return this.change(pathname, body, catalog);
  }

  /** The todos a selection names, or `null` when they are not the ones it counted on any more. */
  private async selected(selection: GridSelectionScope, catalog: GridFieldCatalog<Todo>): Promise<Todo[] | null> {
    const { stored } = this.server;
    if (selection.kind === "explicit") {
      const found = stored.filter((todo: Todo): boolean => selection.ids.includes(todo.id));
      return found.length === selection.ids.length ? found : null;
    }
    const { match, excluded, expectedCount } = selection;
    const loaded = await createArrayGridQueryPort(stored, { catalog }).load(
      { sorting: [], ...match, pagination: { kind: "offset", pageIndex: 0, pageSize: stored.length + 1 }, grouping: [] },
      {},
    );
    const found = loaded.ok ? loaded.value.rows.filter((todo: Todo): boolean => !excluded.includes(todo.id)) : [];
    return found.length === expectedCount ? found : null;
  }

  /** Changes or deletes the todos of a bulk command: all of them or none, as the API does. */
  private async change(pathname: string, body: JsonValue | undefined, catalog: GridFieldCatalog<Todo>): Promise<Response> {
    if (this.server.refusesChanges) return failure("FORBIDDEN", "The list is locked");
    const bulk =
      pathname === "/todos/grid/update"
        ? TodoBulkUpdateSchema.parse(body)
        : { ...TodoBulkRemoveSchema.parse(body), changes: null };
    const todos = await this.selected(bulk.selection, catalog);
    if (todos === null) return success(todoGrid.update, { kind: "conflict", expectedCount: 0, actualCount: 0, issues: [] });
    const locked = todos.filter((todo: Todo): boolean => todo.locked ?? false);
    if (locked.length > 0) {
      const issues = locked.map(({ id }) => ({ rowId: id, columnId: null, message: "This todo is locked" }));
      return success(todoGrid.update, { kind: "rejected", reason: "Some of these todos are locked", issues });
    }
    const { changes } = bulk;
    for (const todo of todos) {
      this.server.announce(
        changes === null
          ? { type: "todo.removed.v1", id: todo.id }
          : { type: "todo.updated.v1", todo: { ...todo, ...changes, updatedAt: 1000 } },
      );
    }
    return success(todoGrid.update, { kind: "applied", affected: todos.length });
  }
}

/** Answers the grid's endpoints on `server` as well, and hands over what they were asked. */
export function serveTodoGrid(server: FakeTodoApi): TodoGridEndpoints {
  const endpoints = new TodoGridEndpoints(server);
  const answerOthers = server.handler;
  server.handler = async (call: ReceivedCall): Promise<Response> =>
    new URL(call.path, "https://api.test").pathname.startsWith("/todos/grid") ? endpoints.answer(call) : answerOthers(call);
  return endpoints;
}

/** The fake API of todos and its health check, with the grid's endpoints. */
export class FakeTodoGridApi extends DemoApi {
  private readonly grid: TodoGridEndpoints;

  public constructor(seed: readonly Todo[]) {
    super(seed);
    this.grid = serveTodoGrid(this);
  }

  /** Every grid query the API was asked, in order. */
  public get gridQueries(): readonly GridQuery[] {
    return this.grid.gridQueries;
  }
}
