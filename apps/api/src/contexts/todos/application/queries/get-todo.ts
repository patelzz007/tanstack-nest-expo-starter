import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { Todo as TodoView } from "@repo/contracts";

import { TodoReader } from "../ports/todo-readers.js";
import { TodoNotFoundError } from "../todo-errors.js";

/** One todo on the list. */
export class GetTodoQuery extends Query<TodoView> {
  public constructor(public readonly id: string) {
    super();
  }
}

/** Fails for a todo that is not on the list. */
@QueryHandler(GetTodoQuery)
export class GetTodoHandler implements IQueryHandler<GetTodoQuery> {
  public constructor(@Inject(TodoReader) private readonly todos: TodoReader) {}

  /** The todo with the ID. */
  public async execute({ id }: GetTodoQuery): Promise<TodoView> {
    const todo = this.todos.byId(id);
    if (todo === undefined) throw new TodoNotFoundError();

    return todo;
  }
}
