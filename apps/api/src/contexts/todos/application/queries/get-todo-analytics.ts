import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridAnalyticsRequest, GridAnalyticsResult, Todo as TodoView } from "@repo/contracts";

import { TodoGridReader } from "../ports/todo-grid.js";

/**
 * The analytics of the todos a grid shows (#51): its groups, with their counts and the todos of the open ones, or a
 * pivot. The server groups and counts; the grid only draws the answer.
 */
export class GetTodoAnalyticsQuery extends Query<GridAnalyticsResult<TodoView>> {
  public constructor(public readonly request: GridAnalyticsRequest) {
    super();
  }
}

/** Reads the analytics. */
@QueryHandler(GetTodoAnalyticsQuery)
export class GetTodoAnalyticsHandler implements IQueryHandler<GetTodoAnalyticsQuery> {
  public constructor(@Inject(TodoGridReader) private readonly grid: TodoGridReader) {}

  /** The analytics that were asked for. */
  public async execute({ request }: GetTodoAnalyticsQuery): Promise<GridAnalyticsResult<TodoView>> {
    return this.grid.analytics(request);
  }
}
