import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { Page, Todo as TodoView, TodoFilters, TodoPageQuery } from "@repo/contracts";

import { TodoReader } from "../ports/todo-readers.js";

/** One page of the todos that pass the filters. */
export class SearchTodosQuery extends Query<Page<TodoView>> {
  public constructor(
    public readonly filters: TodoFilters,
    public readonly page: TodoPageQuery,
  ) {
    super();
  }
}

/** Reads the page with the filters. */
@QueryHandler(SearchTodosQuery)
export class SearchTodosHandler implements IQueryHandler<SearchTodosQuery> {
  public constructor(@Inject(TodoReader) private readonly todos: TodoReader) {}

  /** The page that was asked for. */
  public async execute({ filters, page }: SearchTodosQuery): Promise<Page<TodoView>> {
    return this.todos.page(filters, page);
  }
}
