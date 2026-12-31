import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { Page, PageQuery } from "@repo/contracts";
import type { Activity } from "@repo/contracts/admin";

import { ActivityReader } from "../ports/activity-log.js";

/** One page of what happened to the todos, the newest first, for an administrator. */
export class ListActivityQuery extends Query<Page<Activity>> {
  public constructor(public readonly page: PageQuery) {
    super();
  }
}

/** Reads the page of the log. */
@QueryHandler(ListActivityQuery)
export class ListActivityHandler implements IQueryHandler<ListActivityQuery> {
  public constructor(@Inject(ActivityReader) private readonly activity: ActivityReader) {}

  /** The page that was asked for. */
  public async execute({ page }: ListActivityQuery): Promise<Page<Activity>> {
    return this.activity.page(page);
  }
}
