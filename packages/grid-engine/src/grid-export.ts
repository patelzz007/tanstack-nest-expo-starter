// The table of a server export (answer 38): every row a query matches, in its order, in the columns asked for. Only
// fields of the catalog can be columns, so an export never leaks a field the grid may not show (spec §10). A cell keeps
// its value beside its text, so a writer that keeps types (a workbook) writes numbers and instants as such, and one
// that only has text (CSV, a PDF) writes the same text.
import type { GridExportColumn, GridExportRequest } from "@repo/contracts";

import type { CsvTable } from "./csv.js";
import type { GridCatalog, GridFieldSpec, GridScalar } from "./grid-catalog.js";
import { GridIssues } from "./grid-predicate.js";
import { GridRefusal } from "./grid-refusal.js";
import { selectRows } from "./in-memory-grid.js";
import { instantText } from "./instant-text.js";

/**
 * What a column of an export holds, for a writer that keeps types: a number, an instant (epoch milliseconds), a
 * boolean, or text (a calendar day, a list, and any field with its own export text are text).
 */
export type GridExportKind = "text" | "number" | "instant" | "boolean";

/** One column of an export: its heading, what it holds, and the currency of a field that holds money (else `null`). */
export interface GridExportSheetColumn {
  readonly header: string;
  readonly kind: GridExportKind;
  readonly currency: string | null;
}

/** One cell of an export: the text every writer agrees on, and the value a typed writer keeps (`null` when empty). */
export interface GridExportCell {
  readonly text: string;
  readonly value: GridScalar;
}

/** An export's columns, and its rows, made one at a time as a file is written. */
export interface GridExportSheet {
  readonly columns: readonly GridExportSheetColumn[];
  readonly rows: Iterable<readonly GridExportCell[]>;
}

/** What a field is as a column of an export. */
function exportKind<TRow>(spec: GridFieldSpec<TRow>): GridExportKind {
  if (spec.exportText !== undefined) return "text";
  switch (spec.kind) {
    case "number":
    case "instant":
    case "boolean": {
      return spec.kind;
    }
    case "text":
    case "date":
    case "multi": {
      return "text";
    }
  }
}

/**
 * A row's field as a cell: the field's own export text if it has one, an instant in the viewer's time zone, an empty
 * value as nothing. A text column's value is its text.
 */
function exportCell<TRow>(spec: GridFieldSpec<TRow>, kind: GridExportKind, row: TRow, timeZone: string): GridExportCell {
  if (spec.exportText !== undefined) {
    const text = spec.exportText(row);
    return { text, value: text };
  }
  const value = spec.read(row);
  if (value === null) return { text: "", value: null };
  const text = spec.kind === "instant" ? instantText(Number(value), timeZone) : String(value);
  return { text, value: kind === "text" ? text : value };
}

/** A column asked for, with the field it reads and what it holds. */
interface PickedColumn<TRow> {
  readonly spec: GridFieldSpec<TRow>;
  readonly column: GridExportSheetColumn;
}

/** The rows as cells, made one at a time as they are read. */
function* sheetRows<TRow>(
  rows: readonly TRow[],
  picked: readonly PickedColumn<TRow>[],
  timeZone: string,
): Generator<readonly GridExportCell[]> {
  for (const row of rows) {
    yield picked.map(({ spec, column }: PickedColumn<TRow>): GridExportCell => exportCell(spec, column.kind, row, timeZone));
  }
}

/**
 * The columns and rows of an export, typed. The query is checked and run before this returns, so a bad request fails
 * before anything is written; the rows become cells only as the file is written.
 */
export function exportSheet<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  request: GridExportRequest,
): GridExportSheet {
  const issues = new GridIssues();
  const picked = request.columns.flatMap(({ field, header }: GridExportColumn, index: number): PickedColumn<TRow>[] => {
    const spec = catalog.fields.get(field);
    if (spec === undefined) {
      issues.add(`body.columns.${index}.field`, `No column ${field} can be exported`);
      return [];
    }
    const currency = spec.measure?.kind === "money" ? spec.measure.currency : null;
    return [{ spec, column: { header, kind: exportKind(spec), currency } }];
  });
  if (!issues.isEmpty) throw new GridRefusal("The grid query is not valid", issues.toFieldErrors());

  return {
    columns: picked.map(({ column }: PickedColumn<TRow>): GridExportSheetColumn => column),
    rows: sheetRows(selectRows(rows, catalog, request, "body"), picked, request.timeZone),
  };
}

/** The rows of a sheet as text. */
function* textRows(rows: Iterable<readonly GridExportCell[]>): Generator<string[]> {
  for (const row of rows) yield row.map((cell: GridExportCell): string => cell.text);
}

/**
 * The headings and rows of an export as text, for CSV. The query is checked and run before this returns, so a bad
 * request fails before anything is written; the rows become text only as the file is written.
 */
export function exportTable<TRow>(rows: readonly TRow[], catalog: GridCatalog<TRow>, request: GridExportRequest): CsvTable {
  const sheet = exportSheet(rows, catalog, request);
  return {
    header: sheet.columns.map((column: GridExportSheetColumn): string => column.header),
    rows: textRows(sheet.rows),
  };
}
