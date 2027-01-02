import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridExportFormat,
  GridExportRequest,
  GridFacetRequest,
  GridFilterGroup,
  GridFacets,
  GridMatch,
  GridPage,
  GridTreeQuery,
  ShowcaseDatasetMeta,
} from "@repo/contracts";

import type { DatasetWorkbook } from "../../domain/dataset-workbook.js";
import type { KeyFigureSource } from "../../domain/key-figures.js";
import type { DatasetJson, DatasetRow, ShowcaseDataset } from "../../domain/showcase-dataset.js";

/** The JSON of a stored object, by key. */
export type StoredJsonObject = Readonly<Record<string, DatasetJson>>;

/**
 * A key figure as stored: its JSON, its value's, and what it sums up when it sums up a column, of the rows `where`
 * keeps (`null` keeps them all). The API works the value's `current` out of the rows as they are now, on every read.
 */
export interface StoredKeyFigure {
  readonly entry: StoredJsonObject;
  readonly value: StoredJsonObject;
  readonly source: (KeyFigureSource & { readonly where: GridFilterGroup | null }) | null;
}

/**
 * What a demo shows beside a dataset's rows, stored with it: the API reads none of it but the key figures, whose
 * current values it works out from the rows.
 */
export type DatasetPresentation = Pick<ShowcaseDatasetMeta, "scenario" | "columns" | "workbook"> & {
  readonly kpis: readonly StoredKeyFigure[];
};

/** A dataset as it is stored: its rows and rules, its workbook's cells when it has one, and its presentation data. */
export interface StoredShowcaseDataset {
  readonly dataset: ShowcaseDataset;
  /** A spreadsheet scenario's workbook, whose cells a sheet's save sets (#51, D22), or `null`. */
  readonly workbook: DatasetWorkbook | null;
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

/**
 * One column of an export: its heading, what it holds (an instant is epoch milliseconds), and the currency of a field
 * that holds money in whole minor units, else `null`.
 */
export interface DatasetExportColumn {
  readonly header: string;
  readonly kind: "text" | "number" | "instant" | "boolean";
  readonly currency: string | null;
}

/** One cell of an export: the text every file agrees on, and the value a workbook keeps (`null` when empty). */
export interface DatasetExportCell {
  readonly text: string;
  readonly value: string | number | boolean | null;
}

/** The columns and rows of an export. The rows are made only as the file is written. */
export interface DatasetExportSheet {
  readonly columns: readonly DatasetExportColumn[];
  readonly rows: Iterable<readonly DatasetExportCell[]>;
}

/** What a file is written with: its format, the title of its sheet or first page, and the zone of its instants. */
export interface DatasetFileOptions {
  readonly format: GridExportFormat;
  readonly title: string;
  readonly timeZone: string;
}

/** The content of a written file: text chunks written as they are made (CSV), or the bytes of a whole file. */
export type DatasetFileContent =
  | { readonly kind: "text"; readonly chunks: Iterable<string> }
  | { readonly kind: "bytes"; readonly bytes: Uint8Array };

/** A written export: its media type, the name to save it under, and its content. */
export interface DatasetExportFile {
  readonly mediaType: string;
  readonly fileName: string;
  readonly content: DatasetFileContent;
}

/**
 * Writes an export as a file of the format asked for: CSV as it is read, a workbook or a PDF whole. The adapters
 * (ExcelJS, jsPDF) live in the infrastructure; the query only asks for a format.
 */
export const DatasetFileWriter = Symbol("DatasetFileWriter");
export interface DatasetFileWriter {
  write(sheet: DatasetExportSheet, options: DatasetFileOptions): Promise<DatasetExportFile>;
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
  exportSheet(dataset: ShowcaseDataset, request: GridExportRequest): DatasetExportSheet;
  /** The ids of every row a filter and search match, for a change of all matching rows. */
  matchingIds(dataset: ShowcaseDataset, match: GridMatch): readonly string[];
}
