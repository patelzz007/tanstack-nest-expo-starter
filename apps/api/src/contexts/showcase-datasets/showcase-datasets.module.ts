import { Module } from "@nestjs/common";

import { DatasetFileWriter, ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "./application/ports/showcase-datasets.js";
import { SHOWCASE_DATASET_HANDLERS } from "./application/showcase-dataset-handlers.js";
import { FormatFileWriter } from "./infrastructure/export/format-file-writer.js";
import { FileDatasetRepository } from "./infrastructure/file-dataset-repository.js";
import { GENERATED_DATASETS } from "./infrastructure/generated/generated-datasets.js";
import { InMemoryDatasetGrid } from "./infrastructure/in-memory-dataset-grid.js";
import { ShowcaseDatasetsController } from "./presentation/http/showcase-datasets.controller.js";

/** Where the dataset files are, beside this module in the source and in the build. */
export const DATASET_FOLDER = new URL("./data/", import.meta.url);

/**
 * The admin showcase's datasets (#51): the seeded rows every data table and spreadsheet example reads, served through
 * the grid protocol so that sorting, filtering, search and counts always run here, never in the browser. The rows come
 * from the files in `data/`, or from a seeded generator for the three that are too large for a file, and a change of a
 * row is kept in memory until the API restarts.
 */
@Module({
  controllers: [ShowcaseDatasetsController],
  providers: [
    ...SHOWCASE_DATASET_HANDLERS,
    {
      provide: ShowcaseDatasetRepository,
      useFactory: (): FileDatasetRepository => new FileDatasetRepository(DATASET_FOLDER, GENERATED_DATASETS),
    },
    { provide: ShowcaseDatasetGrid, useFactory: (): InMemoryDatasetGrid => new InMemoryDatasetGrid() },
    { provide: DatasetFileWriter, useFactory: (): FormatFileWriter => new FormatFileWriter() },
  ],
})
export class ShowcaseDatasetsModule {}
