import { Controller, Inject } from "@nestjs/common";
import { QueryBus } from "@nestjs/cqrs";
import { type EndpointRequestInput, type GeneratedRecord, type GridPage, gridContract } from "@repo/contracts";

import { HttpHandler } from "../../../../platform/contract/http-handler.decorator.js";
import { ReadGeneratedRecordsQuery } from "../../application/queries/read-generated-records.js";

const { generatedRecords } = gridContract;

/** The generated records of the million-row grid test. It exists only when GRID_FIXTURES_ENABLED is on. */
@Controller()
export class GeneratedRecordsController {
  public constructor(@Inject(QueryBus) private readonly queries: QueryBus) {}

  /** One page of the generated records a grid query asks for. */
  @HttpHandler(generatedRecords.page)
  public page({ body }: EndpointRequestInput<typeof generatedRecords.page>): Promise<GridPage<GeneratedRecord>> {
    return this.queries.execute(new ReadGeneratedRecordsQuery(body));
  }
}
