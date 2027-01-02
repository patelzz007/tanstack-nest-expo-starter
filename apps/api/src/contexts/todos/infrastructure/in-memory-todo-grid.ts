import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridExportRequest,
  GridFacetRequest,
  GridFacets,
  GridMatch,
  GridPage,
  GridQuery,
  GridSort,
} from "@repo/contracts";
import { analyseRows, exportTable, facetRows, pageRows, selectRows } from "@repo/grid-engine";

import type { TodoExportTable, TodoGridReader, TodoSelector } from "../application/ports/todo-grid.js";
import type { InMemoryTodos } from "./in-memory-todos.js";
import { TODO_GRID_CATALOG } from "./todo-grid-catalog.js";
import type { TodoRecord } from "./todo-records.js";

/** How the todos go when a grid asks for no order: the newest first, as the list of todos gives them. */
export const NEWEST_TODOS_FIRST: readonly GridSort[] = [{ field: "createdAt", direction: "desc", nulls: "last" }];

/** A query's order, or the newest first when it asks for none. */
function orderOf(sorting: readonly GridSort[]): GridSort[] {
  return [...(sorting.length === 0 ? NEWEST_TODOS_FIRST : sorting)];
}

/**
 * The todos' grid over the list in memory. Each call reads the list as it is at that moment; the query is translated
 * from the catalog's allow-list and run here, in place of a database (ADR-0016), so no filter ever becomes SQL.
 */
export class InMemoryTodoGrid implements TodoGridReader, TodoSelector {
  public constructor(private readonly todos: InMemoryTodos) {}

  /** One page of the todos the query asks for, the newest first unless it asks for an order. */
  public page(query: GridQuery): GridPage<TodoRecord> {
    return pageRows(this.todos.snapshot(), TODO_GRID_CATALOG, { ...query, sorting: orderOf(query.sorting) });
  }

  /** How often each value of some columns occurs among the matching todos. */
  public facets(request: GridFacetRequest): GridFacets {
    return facetRows(this.todos.snapshot(), TODO_GRID_CATALOG, request);
  }

  /** The matching todos grouped and counted, or pivoted, by the fields the catalog lets a grid group by. */
  public analytics(request: GridAnalyticsRequest): GridAnalyticsResult<TodoRecord> {
    return analyseRows(this.todos.snapshot(), TODO_GRID_CATALOG, request);
  }

  /** Every matching todo, as text, in the page's order. */
  public exportTable(request: GridExportRequest): TodoExportTable {
    return exportTable(this.todos.snapshot(), TODO_GRID_CATALOG, { ...request, sorting: orderOf(request.sorting) });
  }

  /** The IDs of the todos on the list that the match matches. A problem is reported at the selection's match. */
  public idsMatching(match: GridMatch): string[] {
    return selectRows(this.todos.snapshot(), TODO_GRID_CATALOG, { ...match, sorting: [] }, "body.selection.match").map(
      ({ id }: TodoRecord): string => id,
    );
  }
}
