import { Controller, Inject } from "@nestjs/common";
import { contract, type EndpointRequestInput, type Page, type RemovedTodo, type Todo, type TodoChange } from "@repo/contracts";
import type { Observable } from "rxjs";

import { HttpHandler } from "../../platform/contract/http-handler.decorator.js";
import { StreamHandler } from "../../platform/contract/stream-handler.decorator.js";
import { TodoEvents } from "./todo-events.js";
import { TodosService } from "./todos.service.js";

const { todos } = contract;
type Todos = typeof todos;

/** The todo endpoints of the contract. */
@Controller()
export class TodosController {
  public constructor(
    @Inject(TodosService) private readonly service: TodosService,
    @Inject(TodoEvents) private readonly events: TodoEvents,
  ) {}

  /** Streams changes as they happen. It stands before `byId`, which would otherwise take "changes" for an ID. */
  @StreamHandler(todos.changes)
  public changes(): Observable<TodoChange> {
    return this.events.changes;
  }

  /** One page of all todos. */
  @HttpHandler(todos.list)
  public list({ query }: EndpointRequestInput<Todos["list"]>): Page<Todo> {
    return this.service.list({}, query);
  }

  /** One page of the todos that pass the filters in the body. */
  @HttpHandler(todos.search)
  public search({ query, body }: EndpointRequestInput<Todos["search"]>): Page<Todo> {
    return this.service.list(body, query);
  }

  /** One todo. */
  @HttpHandler(todos.byId)
  public byId({ params }: EndpointRequestInput<Todos["byId"]>): Todo {
    return this.service.get(params.id);
  }

  /** Adds a todo. */
  @HttpHandler(todos.create)
  public create({ body }: EndpointRequestInput<Todos["create"]>): Todo {
    return this.service.create(body);
  }

  /** Replaces a todo as a whole. */
  @HttpHandler(todos.replace)
  public replace({ params, body }: EndpointRequestInput<Todos["replace"]>): Todo {
    return this.service.replace(params.id, body);
  }

  /** Changes some fields of a todo. */
  @HttpHandler(todos.update)
  public update({ params, body }: EndpointRequestInput<Todos["update"]>): Todo {
    return this.service.update(params.id, body);
  }

  /** Removes a todo. */
  @HttpHandler(todos.remove)
  public remove({ params }: EndpointRequestInput<Todos["remove"]>): RemovedTodo {
    return this.service.remove(params.id);
  }
}
