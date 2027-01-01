import { Controller, HttpStatus, Inject, type StreamableFile, UseInterceptors } from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";
import {
  type EndpointRequestInput,
  type GridAnalyticsResult,
  type GridBulkOutcome,
  type GridFacets,
  type GridPage,
  gridContract,
  type Todo,
} from "@repo/contracts";

import { DownloadHandler, fileOf } from "../../../../platform/contract/download-handler.decorator.js";
import { HttpHandler } from "../../../../platform/contract/http-handler.decorator.js";
import { csvChunks } from "../../../../platform/export/csv.js";
import { BulkRemoveTodosCommand } from "../../application/commands/bulk-remove-todos.js";
import { BulkUpdateTodosCommand } from "../../application/commands/bulk-update-todos.js";
import type { TodoExportTable } from "../../application/ports/todo-grid.js";
import { CountTodoFacetsQuery } from "../../application/queries/count-todo-facets.js";
import { ExportTodosQuery } from "../../application/queries/export-todos.js";
import { GetTodoAnalyticsQuery } from "../../application/queries/get-todo-analytics.js";
import { ReadTodoGridQuery } from "../../application/queries/read-todo-grid.js";
import { TodoErrorsInterceptor } from "./todo-errors.interceptor.js";

const { todoGrid } = gridContract;
type TodoGrid = typeof todoGrid;

/** The todos' grid endpoints of the contract (#51). Each sends one query or command; the contract validates and encodes. */
@Controller()
@UseInterceptors(new TodoErrorsInterceptor())
export class TodoGridController {
  public constructor(
    @Inject(CommandBus) private readonly commands: CommandBus,
    @Inject(QueryBus) private readonly queries: QueryBus,
  ) {}

  /** One page of the todos a grid query asks for. */
  @HttpHandler(todoGrid.page)
  public page({ body }: EndpointRequestInput<TodoGrid["page"]>): Promise<GridPage<Todo>> {
    return this.queries.execute(new ReadTodoGridQuery(body));
  }

  /** How often each value of some columns occurs among the matching todos. */
  @HttpHandler(todoGrid.facets)
  public facets({ body }: EndpointRequestInput<TodoGrid["facets"]>): Promise<GridFacets> {
    return this.queries.execute(new CountTodoFacetsQuery(body));
  }

  /** The matching todos grouped and counted, with the todos of the open groups, or pivoted. */
  @HttpHandler(todoGrid.analytics)
  public analytics({ body }: EndpointRequestInput<TodoGrid["analytics"]>): Promise<GridAnalyticsResult<Todo>> {
    return this.queries.execute(new GetTodoAnalyticsQuery(body));
  }

  /** Every matching todo as a CSV file, written as it is sent. A bad query is refused before the first byte. */
  @DownloadHandler(todoGrid.export)
  public async export({ body }: EndpointRequestInput<TodoGrid["export"]>): Promise<StreamableFile> {
    const table: TodoExportTable = await this.queries.execute(new ExportTodosQuery(body));
    return fileOf(todoGrid.export, csvChunks(table));
  }

  /** Changes the selected todos, all of them or none. A repeated idempotency key answers with the first outcome. */
  @HttpHandler(todoGrid.update, { status: HttpStatus.OK })
  public update({ body }: EndpointRequestInput<TodoGrid["update"]>): Promise<GridBulkOutcome> {
    return this.commands.execute(new BulkUpdateTodosCommand(body.selection, body.changes));
  }

  /** Moves the selected todos to the trash, all of them or none. */
  @HttpHandler(todoGrid.remove, { status: HttpStatus.OK })
  public remove({ body }: EndpointRequestInput<TodoGrid["remove"]>): Promise<GridBulkOutcome> {
    return this.commands.execute(new BulkRemoveTodosCommand(body.selection));
  }
}
