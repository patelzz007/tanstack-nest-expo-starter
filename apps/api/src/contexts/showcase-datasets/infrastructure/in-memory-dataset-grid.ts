import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridExportRequest,
  GridFacetRequest,
  GridFacets,
  GridMatch,
  GridPage,
  GridSort,
  GridTreeQuery,
} from "@repo/contracts";
import { analyseRows, exportSheet, GridRefusal, facetRows, pageRows, selectRows } from "@repo/grid-engine";

import type { DatasetExportSheet, ShowcaseDatasetGrid } from "../application/ports/showcase-datasets.js";
import type { DatasetField, DatasetRow, ShowcaseDataset } from "../domain/showcase-dataset.js";
import { datasetCatalog } from "./dataset-catalog.js";

/**
 * The showcase datasets' grid over the rows in memory: the query is checked against the dataset's allow-list and run
 * here by the platform's in-memory executor (ADR-0016), the same one the todos' grid uses, so every grid of the API
 * sorts, filters, searches, counts, groups and aggregates alike. A dataset with a manual order serves its rows in that
 * order when no other is asked, so a row placed first, or right after another, shows there.
 */
/** The sorting asked for, or, when none is and the dataset keeps a manual order, that order. */
function sortingOf(dataset: ShowcaseDataset, sorting: GridSort[]): GridSort[] {
  const { orderField } = dataset;
  return sorting.length > 0 || orderField === null ? sorting : [{ field: orderField, direction: "asc", nulls: "last" }];
}

export class InMemoryDatasetGrid implements ShowcaseDatasetGrid {
  /** One page of the rows the query asks for. */
  public page(dataset: ShowcaseDataset, query: GridTreeQuery): GridPage<DatasetRow> {
    return pageRows(dataset.rows(), datasetCatalog(dataset), { ...query, sorting: sortingOf(dataset, query.sorting) });
  }

  /** How often each value of some columns occurs among the matching rows. Only facetable fields can be counted. */
  public facets(dataset: ShowcaseDataset, request: GridFacetRequest): GridFacets {
    const facetable = new Set(
      dataset.fields
        .filter(({ facetable: counted }: DatasetField): boolean => counted)
        .map(({ name }: DatasetField): string => name),
    );
    const refused = request.fields.filter((field: string): boolean => !facetable.has(field));
    if (refused.length > 0) {
      throw new GridRefusal("The grid query is not valid", {
        "body.fields": refused.map((field: string): string => `No column ${field} can be counted`),
      });
    }
    return facetRows(dataset.rows(), datasetCatalog(dataset), request);
  }

  /**
   * The matching rows grouped and aggregated, or pivoted, by the fields the dataset lets a grid group by and aggregate;
   * any other field is refused as invalid input.
   */
  public analytics(dataset: ShowcaseDataset, request: GridAnalyticsRequest): GridAnalyticsResult<DatasetRow> {
    return analyseRows(dataset.rows(), datasetCatalog(dataset), request);
  }

  /** Every matching row, as text. */
  public exportSheet(dataset: ShowcaseDataset, request: GridExportRequest): DatasetExportSheet {
    return exportSheet(dataset.rows(), datasetCatalog(dataset), { ...request, sorting: sortingOf(dataset, request.sorting) });
  }

  /** The ids of every row the match matches, in stored order. A field the allow-list lacks is invalid input. */
  public matchingIds(dataset: ShowcaseDataset, match: GridMatch): readonly string[] {
    const catalog = datasetCatalog(dataset);
    return selectRows(dataset.rows(), catalog, { ...match, sorting: [] }, "body.match").map((row: DatasetRow): string =>
      String(catalog.idField.read(row)),
    );
  }
}
