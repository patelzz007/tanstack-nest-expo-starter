// The grid's endpoints of the fake todos API (#51, `gridContract.todoGrid`): a page of a grid query, its counts, its
// groups, the CSV export and the bulk changes. They answer through the grid engine the API runs (`@repo/grid-engine`),
// over a catalogue of the same fields, so the client cannot tell. A bulk change is all or none, as the API's is: a
// selection that no longer names the todos it counted is a conflict, one holding a locked todo is refused, and each
// todo changed is announced on the live stream.

import {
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
  analyseRows,
  defineGridCatalog,
  facetRows,
  type GridCatalog,
  GridRefusal,
  pageRows,
  selectRows,
} from "@repo/grid-engine";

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

/** How the todos go when a grid asks for no order, as the API gives them: the newest first. */
const NEWEST_FIRST: GridQuery["sorting"] = [{ field: "createdAt", direction: "desc", nulls: "last" }];

/** The fields of a todo, as the API's grid catalogue has them: done and locked group, and nothing aggregates. */
const CATALOG: GridCatalog<Todo> = defineGridCatalog<Todo>(
  [
    { name: "id", kind: "text", nullable: false, sortable: true, read: (todo: Todo): string => todo.id },
    { name: "title", kind: "text", nullable: false, sortable: true, read: (todo: Todo): string => todo.title },
    { name: "done", kind: "boolean", nullable: false, sortable: true, groupable: true, read: (todo: Todo): boolean => todo.done },
    {
      name: "locked",
      kind: "boolean",
      nullable: false,
      sortable: true,
      groupable: true,
      read: (todo: Todo): boolean => todo.locked ?? false,
    },
    { name: "createdAt", kind: "instant", nullable: false, sortable: true, read: (todo: Todo): number => todo.createdAt },
    { name: "updatedAt", kind: "instant", nullable: false, sortable: true, read: (todo: Todo): number => todo.updatedAt },
  ],
  { search: ["title"], id: "id" },
);

/** The engine's answer, or the API's answer to a query it cannot read: a validation failure. */
function answerOr(answer: () => Response): Response {
  try {
    return answer();
  } catch (error) {
    if (error instanceof GridRefusal) return failure("VALIDATION_FAILED", error.message);
    throw error;
  }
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
  public answer({ path, body }: ReceivedCall): Promise<Response> {
    const { pathname } = new URL(path, "https://api.test");
    return Promise.resolve(answerOr((): Response => this.answerPath(pathname, body)));
  }

  /** The answer of the endpoint at `pathname`. */
  private answerPath(pathname: string, body: JsonValue | undefined): Response {
    const { stored } = this.server;
    if (pathname === todoGrid.page.path) {
      const query = GridQuerySchema.parse(body);
      this.gridQueries.push(query);
      const sorting = query.sorting.length === 0 ? NEWEST_FIRST : query.sorting;
      return success(todoGrid.page, pageRows(stored, CATALOG, { ...query, sorting }));
    }
    if (pathname === todoGrid.facets.path) {
      return success(todoGrid.facets, facetRows(stored, CATALOG, GridFacetRequestSchema.parse(body)));
    }
    if (pathname === todoGrid.analytics.path) {
      return success(todoGrid.analytics, analyseRows(stored, CATALOG, GridAnalyticsRequestSchema.parse(body)));
    }
    if (pathname === todoGrid.export.path) {
      const { columns } = GridExportRequestSchema.parse(body);
      const lines = [columns.map(({ header }) => header).join(","), ...stored.map((todo: Todo): string => todo.title)];
      return new Response(lines.join("\n"), { headers: { "content-type": "text/csv" } });
    }
    return this.change(pathname, body);
  }

  /** The todos a selection names, or `null` when they are not the ones it counted any more. */
  private selected(selection: GridSelectionScope): Todo[] | null {
    const { stored } = this.server;
    if (selection.kind === "explicit") {
      const found = stored.filter((todo: Todo): boolean => selection.ids.includes(todo.id));
      return found.length === selection.ids.length ? found : null;
    }
    const { match, excluded, expectedCount } = selection;
    const matched = selectRows(stored, CATALOG, { ...match, sorting: [] }, "body.selection.match");
    const found = matched.filter((todo: Todo): boolean => !excluded.includes(todo.id));
    return found.length === expectedCount ? found : null;
  }

  /** Changes or deletes the todos of a bulk command: all of them or none, as the API does. */
  private change(pathname: string, body: JsonValue | undefined): Response {
    if (this.server.refusesChanges) return failure("FORBIDDEN", "The list is locked");
    const bulk =
      pathname === todoGrid.update.path
        ? TodoBulkUpdateSchema.parse(body)
        : { ...TodoBulkRemoveSchema.parse(body), changes: null };
    const todos = this.selected(bulk.selection);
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
