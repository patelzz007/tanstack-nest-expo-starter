import { Controller, Inject, UseGuards } from "@nestjs/common";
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

import { AdminGuard } from "../../platform/admin/admin.guard.js";
import { HttpHandler } from "../../platform/contract/http-handler.decorator.js";
import { AdminService } from "./admin.service.js";

const { admin } = adminContract;
type Admin = typeof admin;

/** The admin endpoints of the contract. The guard stands before every one of them. */
@Controller()
@UseGuards(AdminGuard)
@ApiHeader({ name: ADMIN_KEY_HEADER, required: false, description: "Required when the API has an ADMIN_API_KEY." })
export class AdminController {
  public constructor(@Inject(AdminService) private readonly service: AdminService) {}

  /** The numbers about all todos. */
  @HttpHandler(admin.overview)
  public overview(): TodoOverview {
    return this.service.overview();
  }

  /** One page of what happened. */
  @HttpHandler(admin.activity)
  public activity({ query }: EndpointRequestInput<Admin["activity"]>): Page<Activity> {
    return this.service.listActivity(query);
  }

  /** One page of the deleted todos. */
  @HttpHandler(admin.trash)
  public trash({ query }: EndpointRequestInput<Admin["trash"]>): Page<TrashedTodo> {
    return this.service.listTrash(query);
  }

  /** Puts a deleted todo back. */
  @HttpHandler(admin.restore)
  public restore({ params }: EndpointRequestInput<Admin["restore"]>): Todo {
    return this.service.restore(params.id);
  }

  /** Deletes a todo in the trash for good. */
  @HttpHandler(admin.purge)
  public purge({ params }: EndpointRequestInput<Admin["purge"]>): RemovedTodo {
    return this.service.purge(params.id);
  }

  /** Keeps everyone else from changing a todo. */
  @HttpHandler(admin.lock)
  public lock({ params }: EndpointRequestInput<Admin["lock"]>): Todo {
    return this.service.setLocked(params.id, true);
  }

  /** Lets everyone change a todo again. */
  @HttpHandler(admin.unlock)
  public unlock({ params }: EndpointRequestInput<Admin["unlock"]>): Todo {
    return this.service.setLocked(params.id, false);
  }

  /** Puts the starting data back. */
  @HttpHandler(admin.reset)
  public reset(): TodosReset {
    return this.service.reset();
  }
}
