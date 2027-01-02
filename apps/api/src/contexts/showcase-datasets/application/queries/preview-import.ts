import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridQuery, ShowcaseImportLine, ShowcaseImportPreview, ShowcaseNewValue } from "@repo/contracts";

import { type ImportLine, linesDataset, previewImport } from "../../domain/import-preview.js";
import { type DatasetNewValue, type DatasetRow, isDatasetList } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "./find-dataset.js";

/**
 * A preview of pasted lines for a dataset (#51, D21): the lines read and checked as added rows would be, with the
 * values of those that will import, and the page of lines the grid's query asks for. Nothing is stored.
 */
export class PreviewImportQuery extends Query<ShowcaseImportPreview> {
  public constructor(
    public readonly datasetId: string,
    public readonly text: string,
    public readonly mapping: readonly (string | null)[] | null,
    public readonly query: GridQuery,
  ) {
    super();
  }
}

/** A value as the wire carries it: a list of texts as a list of its own. */
function wireValue(value: DatasetNewValue): ShowcaseNewValue {
  return isDatasetList(value) ? [...value] : value;
}

/** A line as the wire carries it. */
function wireLine({ id, line, cells, problem }: ImportLine): ShowcaseImportLine {
  return { id, line, cells: [...cells], problem };
}

/** Reads the preview. */
@QueryHandler(PreviewImportQuery)
export class PreviewImportHandler implements IQueryHandler<PreviewImportQuery> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: ShowcaseDatasetGrid,
  ) {}

  /** The preview. Fails with `DatasetNotFoundError` when there is no such dataset. */
  public async execute({ datasetId, text, mapping, query }: PreviewImportQuery): Promise<ShowcaseImportPreview> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const preview = previewImport(dataset, text, mapping);
    const byId = new Map(preview.lines.map((line: ImportLine): [string, ImportLine] => [line.id, line]));
    const page = this.grid.page(linesDataset(datasetId, preview.lines), query);
    return {
      headings: [...preview.headings],
      mapping: [...preview.mapping],
      lineCount: preview.lines.length,
      ready: preview.ready.map((values: ReadonlyMap<string, DatasetNewValue>): Record<string, ShowcaseNewValue> =>
        Object.fromEntries([...values].map(([name, value]): [string, ShowcaseNewValue] => [name, wireValue(value)])),
      ),
      page: {
        rows: page.rows.flatMap((row: DatasetRow): ShowcaseImportLine[] => {
          const line = byId.get(String(row["id"]));
          return line === undefined ? [] : [wireLine(line)];
        }),
        total: page.total,
        nextCursor: page.nextCursor,
      },
    };
  }
}
