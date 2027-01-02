import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridFilterGroup, ShowcaseDatasetMeta, ShowcaseField } from "@repo/contracts";

import { keyFigureOf } from "../../domain/key-figures.js";
import type { DatasetField, DatasetJson, DatasetRow, ShowcaseDataset } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetGrid, ShowcaseDatasetRepository, type StoredKeyFigure } from "../ports/showcase-datasets.js";
import { findDataset } from "./find-dataset.js";

/**
 * A dataset without its rows: its allow-list, its row count and its presentation data, with each key figure that sums
 * up a column worked out from the rows as they are now, so the figures follow every edit (#51).
 */
export class GetDatasetMetaQuery extends Query<ShowcaseDatasetMeta> {
  public constructor(public readonly datasetId: string) {
    super();
  }
}

/** The text of a row's id, as a match names it. */
function idText(id: DatasetJson | undefined): string {
  return String(id);
}

/** Describes the dataset. */
@QueryHandler(GetDatasetMetaQuery)
export class GetDatasetMetaHandler implements IQueryHandler<GetDatasetMetaQuery> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: ShowcaseDatasetGrid,
  ) {}

  /** The dataset's description, with its rows counted and its key figures worked out as they are now. */
  public async execute({ datasetId }: GetDatasetMetaQuery): Promise<ShowcaseDatasetMeta> {
    const { dataset, workbook, presentation } = await findDataset(this.datasets, datasetId);
    const { kpis, ...shown } = presentation;
    return {
      id: dataset.id,
      rowId: dataset.rowId,
      total: dataset.size,
      fields: dataset.fields.map((field: DatasetField): ShowcaseField => ({
        ...field,
        options: field.options === null ? null : [...field.options],
      })),
      ...shown,
      // A workbook's cells as the saves left them.
      workbook: workbook === null ? shown.workbook : workbook.toJson(),
      kpis: kpis.map((kpi: StoredKeyFigure): DatasetJson => this.keyFigure(dataset, kpi)),
    };
  }

  /** A key figure as stored, or, when it sums up a column, with its current value worked out from the rows now. */
  private keyFigure(dataset: ShowcaseDataset, { entry, value, source }: StoredKeyFigure): DatasetJson {
    if (source === null) return { ...entry };
    return { ...entry, value: { ...value, current: keyFigureOf(this.rowsKept(dataset, source.where), source) } };
  }

  /** The rows of `dataset` that `where` keeps: all of them when it is `null`. */
  private rowsKept(dataset: ShowcaseDataset, where: GridFilterGroup | null): readonly DatasetRow[] {
    if (where === null) return dataset.rows();
    const kept = new Set(this.grid.matchingIds(dataset, { filter: where, search: "" }));
    return dataset.rows().filter((row: DatasetRow): boolean => kept.has(idText(row[dataset.rowId])));
  }
}
