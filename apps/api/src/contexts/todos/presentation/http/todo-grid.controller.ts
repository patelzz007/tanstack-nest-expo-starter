import { Controller, Inject, UseInterceptors } from "@nestjs/common";
import { QueryBus } from "@nestjs/cqrs";
import { type EndpointRequestInput, type GridFacets, type GridPage, gridContract, type Todo } from "@repo/contracts";

import { HttpHandler } from "../../../../platform/contract/http-handler.decorator.js";
import { CountTodoFacetsQuery } from "../../application/queries/count-todo-facets.js";
import { ReadTodoGridQuery } from "../../application/queries/read-todo-grid.js";
import { TodoErrorsInterceptor } from "./todo-errors.interceptor.js";

const { todoGrid } = gridContract;
type TodoGrid = typeof todoGrid;

/** The todos' grid endpoints of the contract (#51). Each sends one query or command; the contract validates and encodes. */
@Controller()
@UseInterceptors(new TodoErrorsInterceptor())
export class TodoGridController {
  public constructor(@Inject(QueryBus) private readonly queries: QueryBus) {}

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
}
