// The grid's endpoints of the fake todos API (#51, `gridContract.todoGrid`): a page of a grid query, its counts, the
// CSV export and the bulk changes. They run a query with the query domain, as the API does, so the client cannot
// tell. A bulk change is all or none, as the API's is: a selection that no longer names the todos it counted is a
// conflict, one holding a locked todo is refused, and each todo changed is announced on the live stream. The analytics
// endpoint groups by one boolean field (done or locked), as far as the admin's overview asks; the API's own executor
// (apps/api/src/platform/grid) is the one that groups in full.

import {
  type GridAnalyticsGroupRow,
  type GridAnalyticsGroupsResult,
  type GridGroupKey,
  GridAnalyticsRequestSchema,
  GridExportRequestSchema,
  GridFacetRequestSchema,
  gridContract,
  type GridQuery,
  GridQuerySchema,
  type GridSelectionScope,
  type JsonValue,
  type Todo,
  type TodoChange,
  TodoBulkRemoveSchema,
  TodoBulkUpdateSchema,
} from "@repo/contracts";
import {
  computeGridFacets,
  createArrayGridQueryPort,
  createGridFieldCatalog,
  createMemoryGridWarnings,
  type GridFieldCatalog,
  matchGridRows,
} from "@repo/ui-kit-logic";

import { failure, type ReceivedCall, success } from "./fake-api.ts";

const { todoGrid } = gridContract;

/** The paths the grid's endpoints answer under. */
export const TODO_GRID_PATH = "/todos/grid";

/** What the endpoints need of the fake API: its todos, whether it refuses changes, and its live stream. */
export interface TodoGridServer {
  readonly stored: readonly Todo[];
  readonly refusesChanges: boolean;
  announce(change: TodoChange): void;
}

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

/** The boolean fields the fake groups by. */
const FLAGS: ReadonlyMap<string, (todo: Todo) => boolean> = new Map([
  ["done", (todo: Todo): boolean => todo.done],
  ["locked", (todo: Todo): boolean => todo.locked ?? false],
]);

/**
 * A grouped view of the todos by one boolean field: a group per value that occurs, false first, each with its count
 * and, when open, its todos. `null` for any other request.
 */
function groupByFlag(stored: readonly Todo[], body: JsonValue | undefined): GridAnalyticsGroupsResult<Todo> | null {
  const request = GridAnalyticsRequestSchema.parse(body);
  const field = request.kind === "groups" && request.levels.length === 1 ? request.levels.at(0)?.field : undefined;
  const flag = field === undefined ? undefined : FLAGS.get(field);
  if (request.kind !== "groups" || field === undefined || flag === undefined) return null;
  const { expansion } = request;
  const groups = [false, true].flatMap((value: boolean): GridAnalyticsGroupRow<Todo>[] => {
    const rows = stored.filter((todo: Todo): boolean => flag(todo) === value);
    if (rows.length === 0) return [];
    const key: GridGroupKey = { kind: "value", value: String(value) };
    const listed = expansion.except.some((path) => JSON.stringify(path) === JSON.stringify([key]));
    const open = (expansion.default === "expanded") !== listed;
    return [
      {
        key,
        path: [key],
        conditions: [{ kind: "condition", field, operator: "eq", value }],
        rowCount: rows.length,
        childCount: rows.length,
        aggregates: [],
        children: open ? { kind: "rows", rows, nextCursor: null } : null,
      },
    ];
  });
  return {
    kind: "groups",
    rowCount: stored.length,
    childCount: groups.length,
    total: null,
    idField: "id",
    children: { kind: "groups", groups, nextCursor: null },
  };
}

/** The grid's endpoints over the todos of a fake API. */
export class TodoGridEndpoints {
  /** Every grid query the API was asked, in order. */
  public readonly gridQueries: GridQuery[] = [];

  public constructor(private readonly server: TodoGridServer) {}

  /** Whether a call is one of the grid's. */
  public static serves(call: ReceivedCall): boolean {
    const { pathname } = new URL(call.path, "https://api.test");
    return pathname.startsWith(TODO_GRID_PATH) || pathname === todoGrid.analytics.path;
  }

  /** Answers a call of the grid's endpoints. */
  public async answer({ path, body }: ReceivedCall): Promise<Response> {
    const { pathname } = new URL(path, "https://api.test");
    const catalog = catalogOf();
    const { stored } = this.server;
    if (pathname === todoGrid.page.path) {
      const query = GridQuerySchema.parse(body);
      this.gridQueries.push(query);
      const loaded = await createArrayGridQueryPort(stored, { catalog }).load(query, {});
      return loaded.ok ? success(todoGrid.page, loaded.value) : failure("VALIDATION_FAILED", loaded.error.message);
    }
    if (pathname === todoGrid.facets.path) {
      const request = GridFacetRequestSchema.parse(body);
      return success(todoGrid.facets, computeGridFacets(stored, request, catalog, createMemoryGridWarnings()));
    }
    if (pathname === todoGrid.analytics.path) {
      const answer = groupByFlag(stored, body);
      return answer === null
        ? failure("VALIDATION_FAILED", "The fake groups by done or locked only")
        : success(todoGrid.analytics, answer);
    }
    if (pathname === todoGrid.export.path) {
      const { columns } = GridExportRequestSchema.parse(body);
      const lines = [columns.map(({ header }) => header).join(","), ...stored.map((todo: Todo): string => todo.title)];
      return new Response(lines.join("\n"), { headers: { "content-type": "text/csv" } });
    }
    return this.change(pathname, body, catalog);
  }

  /** The todos a selection names, or `null` when they are not the ones it counted any more. */
  private selected(selection: GridSelectionScope, catalog: GridFieldCatalog<Todo>): Todo[] | null {
    const { stored } = this.server;
    if (selection.kind === "explicit") {
      const found = stored.filter((todo: Todo): boolean => selection.ids.includes(todo.id));
      return found.length === selection.ids.length ? found : null;
    }
    const { match, excluded, expectedCount } = selection;
    // A match the API cannot read matches nothing, so it is not what the selection counted.
    const matched = matchGridRows(stored, { ...match, sorting: [] }, catalog);
    const found = matched.ok ? matched.value.filter((todo: Todo): boolean => !excluded.includes(todo.id)) : [];
    return found.length === expectedCount ? found : null;
  }

  /** Changes or deletes the todos of a bulk command: all of them or none, as the API does. */
  private change(pathname: string, body: JsonValue | undefined, catalog: GridFieldCatalog<Todo>): Response {
    if (this.server.refusesChanges) return failure("FORBIDDEN", "The list is locked");
    const bulk =
      pathname === todoGrid.update.path
        ? TodoBulkUpdateSchema.parse(body)
        : { ...TodoBulkRemoveSchema.parse(body), changes: null };
    const todos = this.selected(bulk.selection, catalog);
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
