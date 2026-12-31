import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridFacetRequest, GridFacets } from "@repo/contracts";

import { TodoGridReader } from "../ports/todo-grid.js";

/** How often each value of some columns occurs among the todos a grid's filter and search match (FIL-010, FIL-011). */
export class CountTodoFacetsQuery extends Query<GridFacets> {
  public constructor(public readonly request: GridFacetRequest) {
    super();
  }
}

/** Counts the values. */
@QueryHandler(CountTodoFacetsQuery)
export class CountTodoFacetsHandler implements IQueryHandler<CountTodoFacetsQuery> {
  public constructor(@Inject(TodoGridReader) private readonly grid: TodoGridReader) {}

  /** The counts that were asked for. */
  public async execute({ request }: CountTodoFacetsQuery): Promise<GridFacets> {
    return this.grid.facets(request);
  }
}
