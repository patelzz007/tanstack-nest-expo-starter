import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridPage, GridQuery, Todo as TodoView } from "@repo/contracts";

import { TodoGridReader } from "../ports/todo-grid.js";

/** One page of the todos that a grid asks for (answer 33). */
export class ReadTodoGridQuery extends Query<GridPage<TodoView>> {
  public constructor(public readonly query: GridQuery) {
    super();
  }
}

/** Reads the page. */
@QueryHandler(ReadTodoGridQuery)
export class ReadTodoGridHandler implements IQueryHandler<ReadTodoGridQuery> {
  public constructor(@Inject(TodoGridReader) private readonly grid: TodoGridReader) {}

  /** The page that was asked for. */
  public async execute({ query }: ReadTodoGridQuery): Promise<GridPage<TodoView>> {
    return this.grid.page(query);
  }
}
