import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridExportRequest,
  GridFacetRequest,
  GridFacets,
  GridMatch,
  GridPage,
  GridTreeQuery,
  ShowcaseDatasetMeta,
} from "@repo/contracts";

import type { DatasetRow, ShowcaseDataset } from "../../domain/showcase-dataset.js";

/** What a demo shows beside a dataset's rows: stored with it, never read by the API. */
export type DatasetPresentation = Pick<ShowcaseDatasetMeta, "scenario" | "columns" | "kpis" | "workbook">;

/** A dataset as it is stored: its rows and rules, and its presentation data. */
export interface StoredShowcaseDataset {
  readonly dataset: ShowcaseDataset;
  readonly presentation: DatasetPresentation;
}

/**
 * The showcase's datasets by id. An adapter loads a dataset the first time it is asked for and keeps it, with the
 * changes made to it, until the API stops.
 */
export const ShowcaseDatasetRepository = Symbol("ShowcaseDatasetRepository");
export interface ShowcaseDatasetRepository {
  /** The dataset with this id, or `null` when there is none. */
  find(id: string): Promise<StoredShowcaseDataset | null>;
}

/** The headings and rows of an export, as text. The rows are made only as the file is written. */
export interface DatasetExportTable {
  readonly header: readonly string[];
  readonly rows: Iterable<readonly string[]>;
}

/**
 * A dataset as a grid reads it: a page of a grid query, the counts of some columns' values, the analytics of a grouped
 * view or a pivot (grouping, aggregates and totals, all computed here: the owner's "everything on the server"), and
 * every match for an export. An adapter checks the query against the dataset's allow-list, and fails as invalid input for anything else,
 * before it reads a row.
 */
export const ShowcaseDatasetGrid = Symbol("ShowcaseDatasetGrid");
export interface ShowcaseDatasetGrid {
  /** One page of the rows the query asks for, with the total of all matches: of a tree, one level, each row with its node. */
  page(dataset: ShowcaseDataset, query: GridTreeQuery): GridPage<DatasetRow>;
  /** How often each value of some columns occurs among the matching rows. */
  facets(dataset: ShowcaseDataset, request: GridFacetRequest): GridFacets;
  /** The matching rows grouped and aggregated, with a page of every open group's rows, or a pivot of them. */
  analytics(dataset: ShowcaseDataset, request: GridAnalyticsRequest): GridAnalyticsResult<DatasetRow>;
  /** Every matching row, in the order asked for, in the columns asked for. */
  exportTable(dataset: ShowcaseDataset, request: GridExportRequest): DatasetExportTable;
  /** The ids of every row a filter and search match, for a change of all matching rows. */
  matchingIds(dataset: ShowcaseDataset, match: GridMatch): readonly string[];
}
