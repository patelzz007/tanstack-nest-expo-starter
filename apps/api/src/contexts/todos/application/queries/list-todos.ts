import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { Page, Todo as TodoView, TodoPageQuery } from "@repo/contracts";

import { TodoReader } from "../ports/todo-readers.js";

/** One page of all todos on the list. */
export class ListTodosQuery extends Query<Page<TodoView>> {
  public constructor(public readonly page: TodoPageQuery) {
    super();
  }
}

/** Reads the page without filters. */
@QueryHandler(ListTodosQuery)
export class ListTodosHandler implements IQueryHandler<ListTodosQuery> {
  public constructor(@Inject(TodoReader) private readonly todos: TodoReader) {}

  /** The page that was asked for. */
  public async execute({ page }: ListTodosQuery): Promise<Page<TodoView>> {
    return this.todos.page({}, page);
  }
}
