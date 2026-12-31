import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridExportRequest } from "@repo/contracts";

import { type TodoExportTable, TodoGridReader } from "../ports/todo-grid.js";

/** Every todo a grid's query matches, in its order, as a table for a file (answer 38). */
export class ExportTodosQuery extends Query<TodoExportTable> {
  public constructor(public readonly request: GridExportRequest) {
    super();
  }
}

/** Reads the table. */
@QueryHandler(ExportTodosQuery)
export class ExportTodosHandler implements IQueryHandler<ExportTodosQuery> {
  public constructor(@Inject(TodoGridReader) private readonly grid: TodoGridReader) {}

  /** The table that was asked for. Its rows become text only as the file is written. */
  public async execute({ request }: ExportTodosQuery): Promise<TodoExportTable> {
    return this.grid.exportTable(request);
  }
}
