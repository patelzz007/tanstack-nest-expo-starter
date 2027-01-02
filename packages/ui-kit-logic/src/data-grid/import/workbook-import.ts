// The XLSX import parser: the file's bytes, within the byte limit, go to the `WorkbookReader` port (ExcelJS on the
// web), and the chosen sheet becomes a parsed table. The first non-empty row is the header; empty rows are skipped;
// dates come back from their serials through the import's zone; a formula stays a formula (with its cached result),
// never evaluated here, so an imported formula is never mistaken for literal text (spec 5.10).

import { z } from "zod";

import { itemAt } from "../../list/item-at";
import { EMPTY_VALUE, type DocumentScalar, type DocumentValue } from "../export/document-value";
import { excelSerialToEpoch } from "../export/excel-dates";
import type { TransferWarning } from "../export/table-document";
import type { ReadWorkbook, ReadWorkbookSheet, WorkbookCell } from "../export/workbook-model";
import type { FileSource, ImportRecordParser, ParseContext, ParseOutcome, WorkbookReader } from "../ports/import-ports";
import { fallbackHeader, limitBreach, uniqueHeaders, type ParsedRow, type ParsedTable } from "./parsed-table";
import { readSourceBytes } from "./source-bytes";

/**
 * Which sheet to read (by name, compared without case; else the first) and which row holds the headers (its 1-based
 * row number; else the first non-empty row). A grid export with header groups has its headers below them.
 */
export interface WorkbookImportOptions {
  readonly sheet?: string;
  readonly headerRow?: number;
}

/** A cached formula result as a typed value. */
function resultValue(result: string | number | boolean | null): DocumentScalar {
  if (result === null) {
    return EMPTY_VALUE;
  }
  if (result === true || result === false) {
    return { kind: "boolean", boolean: result };
  }
  const number = z.number().safeParse(result);
  return number.success ? { kind: "number", number: number.data } : { kind: "text", text: String(result) };
}

/** A workbook cell as a typed value, and whether it held a date no instant can stand for. */
function cellValue(cell: WorkbookCell, timeZone: string, tally: { badDates: number }): DocumentValue {
  switch (cell.kind) {
    case "empty": {
      return EMPTY_VALUE;
    }
    case "text": {
      return cell.text.length === 0 ? EMPTY_VALUE : { kind: "text", text: cell.text };
    }
    case "number": {
      return { kind: "number", number: cell.number };
    }
    case "boolean": {
      return { kind: "boolean", boolean: cell.boolean };
    }
    case "date": {
      const epochMs = excelSerialToEpoch(cell.serial, timeZone);
      if (epochMs === null) {
        tally.badDates += 1;
        return EMPTY_VALUE;
      }
      return { kind: "date", epochMs };
    }
    case "formula": {
      return { kind: "formula", formula: cell.formula, result: resultValue(cell.result) };
    }
  }
}

/** The text of a header cell. */
function headerText(value: DocumentValue, index: number): string {
  switch (value.kind) {
    case "text": {
      return value.text.trim().length > 0 ? value.text.trim() : fallbackHeader(index);
    }
    case "number": {
      return String(value.number);
    }
    case "boolean": {
      return String(value.boolean);
    }
    default: {
      return fallbackHeader(index);
    }
  }
}

/** The sheet to read, or `null` when the workbook has none (or none of that name). */
function chosenSheet(workbook: ReadWorkbook, name: string | undefined): ReadWorkbookSheet | null {
  if (name === undefined) {
    return workbook.sheets.at(0) ?? null;
  }
  return workbook.sheets.find((sheet: ReadWorkbookSheet): boolean => sheet.name.toLowerCase() === name.toLowerCase()) ?? null;
}

/**
 * A sheet as a parsed table: the header is the first non-empty row (from `headerRow` on, when given), every
 * later non-empty row a data row numbered as the spreadsheet numbers it. Rows above the header are left out.
 *
 * **Design:** pure function.
 */
export function sheetTable(
  sheet: ReadWorkbookSheet,
  timeZone: string,
  headerRow: number | null = null,
): { readonly table: ParsedTable; readonly warnings: readonly TransferWarning[] } {
  const tally = { badDates: 0 };
  const rows: { readonly sourceRow: number; readonly values: readonly DocumentValue[] }[] = [];
  for (const [index, cells] of sheet.rows.entries()) {
    const values = cells.map((cell: WorkbookCell): DocumentValue => cellValue(cell, timeZone, tally));
    if (values.some((value: DocumentValue): boolean => value.kind !== "empty")) {
      rows.push({ sourceRow: index + 1, values });
    }
  }
  const kept = headerRow === null ? rows : rows.filter((row): boolean => row.sourceRow >= headerRow);
  const [header, ...body] = kept;
  const headerValues = header === undefined ? [] : header.values;
  const width = Math.max(0, ...kept.map((row) => row.values.length));
  const named = uniqueHeaders(
    Array.from({ length: width }, (_unused: undefined, index: number): string =>
      headerText(itemAt(headerValues, index, EMPTY_VALUE), index),
    ),
  );
  const warnings: TransferWarning[] = [];
  if (named.renamed) {
    warnings.push({ code: "headers-renamed", message: "Some columns had the same header; later ones were numbered." });
  }
  if (tally.badDates > 0) {
    warnings.push({ code: "date-out-of-range", message: `${String(tally.badDates)} date(s) outside 1900–9999 were left empty.` });
  }
  return {
    table: {
      headers: named.headers,
      keys: named.headers,
      columnTypes: named.headers.map((): null => null),
      rows: body.map((row): ParsedRow => ({
        sourceRow: row.sourceRow,
        cells: Array.from(
          { length: width },
          (_unused: undefined, index: number): DocumentValue => row.values.at(index) ?? EMPTY_VALUE,
        ),
      })),
    },
    warnings,
  };
}

/** The message of a thrown value. */
function messageOf<TThrown>(thrown: TThrown): string {
  return thrown instanceof Error ? thrown.message : String(thrown);
}

/**
 * The XLSX import parser over a workbook reader.
 *
 * **How to use:** `workbookImportParser(createExcelJsWorkbookReader(), { sheet: "Data" })`.
 * **Design:** adapter of the `ImportRecordParser` port; the reader is itself a port.
 */
export function workbookImportParser(reader: WorkbookReader, options: WorkbookImportOptions = {}): ImportRecordParser {
  return {
    kind: "xlsx",
    parse: async (source: FileSource, context: ParseContext): Promise<ParseOutcome> => {
      const read = await readSourceBytes(source, context.limits.maxBytes, context);
      if (!read.ok) {
        return read;
      }
      context.onProgress?.({ phase: "parsing", done: 0, total: null });
      let workbook: ReadWorkbook;
      try {
        workbook = await reader.read(read.bytes, context.signal);
      } catch (error) {
        return {
          ok: false,
          error: { code: "invalid-workbook", message: `The workbook could not be read (${messageOf(error)}).` },
        };
      }
      const sheet = chosenSheet(workbook, options.sheet);
      if (sheet === null) {
        return { ok: false, error: { code: "no-worksheet", message: "The workbook has no sheet to import." } };
      }
      if (sheet.rows.length > context.limits.maxRows + 1) {
        return limitBreachOutcome(context, sheet.rows.length);
      }
      const { table, warnings } = sheetTable(sheet, context.timeZone, options.headerRow ?? null);
      const breach = limitBreach(table, context.limits);
      return breach === null ? { ok: true, table, warnings } : { ok: false, error: breach };
    },
  };
}

/** The outcome of a sheet with more rows than the limit, found before the rows are converted. */
function limitBreachOutcome(context: ParseContext, rowCount: number): ParseOutcome {
  return {
    ok: false,
    error: {
      code: "too-many-rows",
      message: `The sheet has ${String(rowCount)} rows, more than the ${String(context.limits.maxRows)} one import takes.`,
    },
  };
}
