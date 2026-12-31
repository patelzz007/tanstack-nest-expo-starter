import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GeneratedRecord, GridPage, GridQuery } from "@repo/contracts";

import { GeneratedRecordReader } from "../ports/generated-records.js";

/** One page of the generated records that a grid asks for. */
export class ReadGeneratedRecordsQuery extends Query<GridPage<GeneratedRecord>> {
  public constructor(public readonly query: GridQuery) {
    super();
  }
}

/** Reads the page. */
@QueryHandler(ReadGeneratedRecordsQuery)
export class ReadGeneratedRecordsHandler implements IQueryHandler<ReadGeneratedRecordsQuery> {
  public constructor(@Inject(GeneratedRecordReader) private readonly records: GeneratedRecordReader) {}

  /** The page that was asked for. */
  public async execute({ query }: ReadGeneratedRecordsQuery): Promise<GridPage<GeneratedRecord>> {
    return this.records.page(query);
  }
}
