import { Controller, Inject, UseGuards, UseInterceptors } from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";
import { ApiHeader } from "@nestjs/swagger";
import type { EndpointRequestInput, Page, RemovedTodo, Todo } from "@repo/contracts";
import {
  type Activity,
  ADMIN_KEY_HEADER,
  adminContract,
  type TodoOverview,
  type TodosReset,
  type TrashedTodo,
} from "@repo/contracts/admin";

import { AdminGuard } from "../../../../platform/admin/admin.guard.js";
import { HttpHandler } from "../../../../platform/contract/http-handler.decorator.js";
import { LockTodoCommand } from "../../application/commands/lock-todo.js";
import { PurgeTodoCommand } from "../../application/commands/purge-todo.js";
import { ResetTodosCommand } from "../../application/commands/reset-todos.js";
import { RestoreTodoCommand } from "../../application/commands/restore-todo.js";
import { UnlockTodoCommand } from "../../application/commands/unlock-todo.js";
import { GetOverviewQuery } from "../../application/queries/get-overview.js";
import { ListActivityQuery } from "../../application/queries/list-activity.js";
import { ListTrashQuery } from "../../application/queries/list-trash.js";
import { TodoErrorsInterceptor } from "./todo-errors.interceptor.js";

const { admin } = adminContract;
type Admin = typeof admin;

/** The admin endpoints of the contract. The guard stands before every one of them. */
@Controller()
@UseGuards(AdminGuard)
@UseInterceptors(new TodoErrorsInterceptor())
@ApiHeader({ name: ADMIN_KEY_HEADER, required: false, description: "Required when the API has an ADMIN_API_KEY." })
export class AdminController {
  public constructor(
    @Inject(CommandBus) private readonly commands: CommandBus,
    @Inject(QueryBus) private readonly queries: QueryBus,
  ) {}

  /** The numbers about all todos. */
  @HttpHandler(admin.overview)
  public overview(): Promise<TodoOverview> {
    return this.queries.execute(new GetOverviewQuery());
  }

  /** One page of what happened. */
  @HttpHandler(admin.activity)
  public activity({ query }: EndpointRequestInput<Admin["activity"]>): Promise<Page<Activity>> {
    return this.queries.execute(new ListActivityQuery(query));
  }

  /** One page of the deleted todos. */
  @HttpHandler(admin.trash)
  public trash({ query }: EndpointRequestInput<Admin["trash"]>): Promise<Page<TrashedTodo>> {
    return this.queries.execute(new ListTrashQuery(query));
  }

  /** Puts a deleted todo back. */
  @HttpHandler(admin.restore)
  public restore({ params }: EndpointRequestInput<Admin["restore"]>): Promise<Todo> {
    return this.commands.execute(new RestoreTodoCommand(params.id));
  }

  /** Deletes a todo in the trash for good. */
  @HttpHandler(admin.purge)
  public purge({ params }: EndpointRequestInput<Admin["purge"]>): Promise<RemovedTodo> {
    return this.commands.execute(new PurgeTodoCommand(params.id));
  }

  /** Keeps everyone else from changing a todo. */
  @HttpHandler(admin.lock)
  public lock({ params }: EndpointRequestInput<Admin["lock"]>): Promise<Todo> {
    return this.commands.execute(new LockTodoCommand(params.id));
  }

  /** Lets everyone change a todo again. */
  @HttpHandler(admin.unlock)
  public unlock({ params }: EndpointRequestInput<Admin["unlock"]>): Promise<Todo> {
    return this.commands.execute(new UnlockTodoCommand(params.id));
  }

  /** Puts the starting data back. */
  @HttpHandler(admin.reset)
  public reset(): Promise<TodosReset> {
    return this.commands.execute(new ResetTodosCommand());
  }
}
