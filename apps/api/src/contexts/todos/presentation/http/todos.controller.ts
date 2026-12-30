import { Controller, Inject, UseInterceptors } from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";
import { contract, type EndpointRequestInput, type Page, type RemovedTodo, type Todo, type TodoChange } from "@repo/contracts";
import type { Observable } from "rxjs";

import { HttpHandler } from "../../../../platform/contract/http-handler.decorator.js";
import { StreamHandler } from "../../../../platform/contract/stream-handler.decorator.js";
import { CreateTodoCommand } from "../../application/commands/create-todo.js";
import { RemoveTodoCommand } from "../../application/commands/remove-todo.js";
import { ReplaceTodoCommand } from "../../application/commands/replace-todo.js";
import { UpdateTodoCommand } from "../../application/commands/update-todo.js";
import { TodoChangeFeed } from "../../application/ports/todo-changes.js";
import { GetTodoQuery } from "../../application/queries/get-todo.js";
import { ListTodosQuery } from "../../application/queries/list-todos.js";
import { SearchTodosQuery } from "../../application/queries/search-todos.js";
import { TodoErrorsInterceptor } from "./todo-errors.interceptor.js";

const { todos } = contract;
type Todos = typeof todos;

/** The todo endpoints of the contract. Each sends one command or query; the contract validates and encodes. */
@Controller()
@UseInterceptors(new TodoErrorsInterceptor())
export class TodosController {
  public constructor(
    @Inject(CommandBus) private readonly commands: CommandBus,
    @Inject(QueryBus) private readonly queries: QueryBus,
    @Inject(TodoChangeFeed) private readonly feed: TodoChangeFeed,
  ) {}

  /** Streams changes as they happen. It stands before `byId`, which would otherwise take "changes" for an ID. */
  @StreamHandler(todos.changes)
  public changes(): Observable<TodoChange> {
    return this.feed.changes;
  }

  /** One page of all todos. */
  @HttpHandler(todos.list)
  public list({ query }: EndpointRequestInput<Todos["list"]>): Promise<Page<Todo>> {
    return this.queries.execute(new ListTodosQuery(query));
  }

  /** One page of the todos that pass the filters in the body. */
  @HttpHandler(todos.search)
  public search({ query, body }: EndpointRequestInput<Todos["search"]>): Promise<Page<Todo>> {
    return this.queries.execute(new SearchTodosQuery(body, query));
  }

  /** One todo. */
  @HttpHandler(todos.byId)
  public byId({ params }: EndpointRequestInput<Todos["byId"]>): Promise<Todo> {
    return this.queries.execute(new GetTodoQuery(params.id));
  }

  /** Adds a todo. */
  @HttpHandler(todos.create)
  public create({ body }: EndpointRequestInput<Todos["create"]>): Promise<Todo> {
    return this.commands.execute(new CreateTodoCommand(body));
  }

  /** Replaces a todo as a whole. */
  @HttpHandler(todos.replace)
  public replace({ params, body }: EndpointRequestInput<Todos["replace"]>): Promise<Todo> {
    return this.commands.execute(new ReplaceTodoCommand(params.id, body));
  }

  /** Changes some fields of a todo. */
  @HttpHandler(todos.update)
  public update({ params, body }: EndpointRequestInput<Todos["update"]>): Promise<Todo> {
    return this.commands.execute(new UpdateTodoCommand(params.id, body));
  }

  /** Moves a todo to the trash. */
  @HttpHandler(todos.remove)
  public remove({ params }: EndpointRequestInput<Todos["remove"]>): Promise<RemovedTodo> {
    return this.commands.execute(new RemoveTodoCommand(params.id));
  }
}
