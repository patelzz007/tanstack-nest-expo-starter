import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { Page, PageQuery } from "@repo/contracts";
import type { TrashedTodo } from "@repo/contracts/admin";

import { TrashReader } from "../ports/todo-readers.js";

/** One page of the trash, the latest deleted first, for an administrator. */
export class ListTrashQuery extends Query<Page<TrashedTodo>> {
  public constructor(public readonly page: PageQuery) {
    super();
  }
}

/** Reads the page of the trash. */
@QueryHandler(ListTrashQuery)
export class ListTrashHandler implements IQueryHandler<ListTrashQuery> {
  public constructor(@Inject(TrashReader) private readonly trash: TrashReader) {}

  /** The page that was asked for. */
  public async execute({ page }: ListTrashQuery): Promise<Page<TrashedTodo>> {
    return this.trash.page(page);
  }
}
