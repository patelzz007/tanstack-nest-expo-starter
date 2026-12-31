import { Module } from "@nestjs/common";

import { GeneratedRecordReader } from "./application/ports/generated-records.js";
import { ReadGeneratedRecordsHandler } from "./application/queries/read-generated-records.js";
import { GeneratedRecords } from "./infrastructure/generated-records.js";
import { GeneratedRecordsController } from "./presentation/http/generated-records.controller.js";

/**
 * The test data of the data grid (#51, answer 34): a million generated records that a grid pages through, to show that
 * it never needs them all. The application imports it only when GRID_FIXTURES_ENABLED is on, which is never in
 * production, so its route does not exist otherwise.
 */
@Module({
  controllers: [GeneratedRecordsController],
  providers: [ReadGeneratedRecordsHandler, { provide: GeneratedRecordReader, useClass: GeneratedRecords }],
})
export class GridFixturesModule {}
