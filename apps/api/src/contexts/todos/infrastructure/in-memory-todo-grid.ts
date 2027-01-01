import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridExportRequest,
  GridFacetRequest,
  GridFacets,
  GridMatch,
  GridPage,
  GridQuery,
} from "@repo/contracts";

import { exportTable } from "../../../platform/grid/grid-export.js";
import { analyseGroups } from "../../../platform/grid/grid-groups.js";
import { analysePivot } from "../../../platform/grid/grid-pivot.js";
import { facetRows, pageRows, selectRows } from "../../../platform/grid/in-memory-grid.js";
import type { TodoExportTable, TodoGridReader, TodoSelector } from "../application/ports/todo-grid.js";
import type { InMemoryTodos } from "./in-memory-todos.js";
import { TODO_GRID_CATALOG } from "./todo-grid-catalog.js";
import type { TodoRecord } from "./todo-records.js";

/**
 * The todos' grid over the list in memory. Each call reads the list as it is at that moment; the query is translated
 * from the catalog's allow-list and run here, in place of a database (ADR-0016), so no filter ever becomes SQL.
 */
export class InMemoryTodoGrid implements TodoGridReader, TodoSelector {
  public constructor(private readonly todos: InMemoryTodos) {}

  /** One page of the todos the query asks for. */
  public page(query: GridQuery): GridPage<TodoRecord> {
    return pageRows(this.todos.snapshot(), TODO_GRID_CATALOG, query);
  }

  /** How often each value of some columns occurs among the matching todos. */
  public facets(request: GridFacetRequest): GridFacets {
    return facetRows(this.todos.snapshot(), TODO_GRID_CATALOG, request);
  }

  /** The matching todos grouped and counted, or pivoted, by the fields the catalog lets a grid group by. */
  public analytics(request: GridAnalyticsRequest): GridAnalyticsResult<TodoRecord> {
    const todos = this.todos.snapshot();
    return request.kind === "groups"
      ? analyseGroups(todos, TODO_GRID_CATALOG, request)
      : analysePivot(todos, TODO_GRID_CATALOG, request);
  }

  /** Every matching todo, as text. */
  public exportTable(request: GridExportRequest): TodoExportTable {
    return exportTable(this.todos.snapshot(), TODO_GRID_CATALOG, request);
  }

  /** The IDs of the todos on the list that the match matches. A problem is reported at the selection's match. */
  public idsMatching(match: GridMatch): string[] {
    return selectRows(this.todos.snapshot(), TODO_GRID_CATALOG, { ...match, sorting: [] }, "body.selection.match").map(
      ({ id }: TodoRecord): string => id,
    );
  }
}
