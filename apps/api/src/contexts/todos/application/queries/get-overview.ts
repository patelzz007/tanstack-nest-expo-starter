import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { TodoOverview } from "@repo/contracts/admin";

import { OverviewReader } from "../ports/todo-readers.js";

/** The numbers about all todos at this moment, for an administrator. */
export class GetOverviewQuery extends Query<TodoOverview> {}

/** Reads the numbers. */
@QueryHandler(GetOverviewQuery)
export class GetOverviewHandler implements IQueryHandler<GetOverviewQuery> {
  public constructor(@Inject(OverviewReader) private readonly reader: OverviewReader) {}

  /** The numbers now. */
  public async execute(): Promise<TodoOverview> {
    return this.reader.overview();
  }
}
