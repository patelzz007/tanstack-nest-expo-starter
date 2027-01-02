// The workbook model: what an XLSX file holds, independent of the library that writes it (ExcelJS today, behind the
// `WorkbookWriter` port). Several sheets; typed cells (number, date as a 1900-system serial, boolean, text, formula);
// column widths; header, group, subtotal and total row styles; merged header-group cells. Turning a table document
// into a sheet applies the security rules here, once: text cells are cleaned of characters XML cannot hold, capped at
// the spreadsheet limit and guarded against formula injection; a formula is written as a formula only when its column
// is marked for formulas, the export keeps formulas and the formula does not reach outside the workbook.

import { z } from "zod";

import { guardFormulaText } from "../security/formula-guard";
import { isoInstantText, resolvedValue, type DocumentScalar, type DocumentValue } from "./document-value";
import { epochToExcelSerial } from "./excel-dates";
import {
  cellForExport,
  type DocumentCell,
  type DocumentColumn,
  type TableDocument,
  type TransferWarning,
} from "./table-document";
import { isUnsafeFormula, withoutXmlUnsafeCharacters } from "./text-safety";

/** A scalar a formula's cached result can be in a workbook. */
const WorkbookResultSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** One cell of a workbook. A date is a 1900-system serial; a formula's text has no leading `=`. */
export const WorkbookCellSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("empty") }),
  z.object({ kind: z.literal("text"), text: z.string() }),
  z.object({ kind: z.literal("number"), number: z.number() }),
  z.object({ kind: z.literal("boolean"), boolean: z.boolean() }),
  z.object({ kind: z.literal("date"), serial: z.number() }),
  z.object({ kind: z.literal("formula"), formula: z.string(), result: WorkbookResultSchema }),
]);

/** One cell of a workbook. */
export type WorkbookCell = z.output<typeof WorkbookCellSchema>;

/** How a row looks: the header rows, a body row, a group header, a subtotal or the totals. */
export type WorkbookRowStyle = "header-group" | "header" | "body" | "group" | "subtotal" | "total";

/** One row of a sheet. `outlineLevel` is the group depth, for the spreadsheet's outline (collapsible groups). */
export interface WorkbookRow {
  readonly style: WorkbookRowStyle;
  readonly outlineLevel: number;
  readonly cells: readonly WorkbookCell[];
}

/** Cells merged across one row: from `column` (0-based) over `columnSpan` columns. */
export interface WorkbookMerge {
  readonly row: number;
  readonly column: number;
  readonly columnSpan: number;
}

/** One sheet. `frozenRows` header rows stay in view while scrolling; `dateFormat` is the number format of dates. */
export interface WorkbookSheet {
  readonly name: string;
  readonly columnWidths: readonly (number | null)[];
  readonly rows: readonly WorkbookRow[];
  readonly merges: readonly WorkbookMerge[];
  readonly frozenRows: number;
  readonly dateFormat: string;
}

/** A workbook of one or more sheets. */
export interface WorkbookDocument {
  readonly sheets: readonly WorkbookSheet[];
}

/** A sheet as a workbook reader gives it: the name and the rows of cells, as they are in the file. */
export interface ReadWorkbookSheet {
  readonly name: string;
  readonly rows: readonly (readonly WorkbookCell[])[];
}

/** A workbook as a reader gives it. */
export interface ReadWorkbook {
  readonly sheets: readonly ReadWorkbookSheet[];
}

/** The most characters a spreadsheet cell holds (Excel's limit). */
export const MAX_WORKBOOK_TEXT_LENGTH = 32_767;
/** The first half of a surrogate pair at the end of a string. */
const HIGH_SURROGATE_AT_END = /[\uD800-\uDBFF]$/;
/** The most characters a sheet name holds. */
const MAX_SHEET_NAME_LENGTH = 31;
/** Characters a sheet name cannot hold. */
const SHEET_NAME_UNSAFE = /[[\]:*?/\\]/g;
/** Runs of whitespace, folded to one space. */
const WHITESPACE_RUN = /\s+/g;
/** Apostrophes at either end of a sheet name, which a spreadsheet refuses. */
const SHEET_NAME_EDGE_APOSTROPHES = /^'+|'+$/g;
/** The number format of dates: ISO-like, unambiguous in every locale. */
export const DEFAULT_WORKBOOK_DATE_FORMAT = "yyyy-mm-dd hh:mm:ss";

/** How a document becomes a sheet. */
export interface WorkbookSheetOptions {
  readonly values: "raw" | "formatted";
  readonly formulas: "keep" | "values";
  /** The zone whose wall clock dates are written in (spreadsheets have no zone). */
  readonly timeZone: string;
}

/** What turning a document into a sheet repaired, counted, so the warnings stay few. */
interface SheetTally {
  truncated: number;
  outOfRangeDates: number;
  unsafeFormulas: number;
}

/** Text as a safe text cell: XML-safe, capped, and guarded against formula injection. */
function textCell(text: string, tally: SheetTally): WorkbookCell {
  const clean = withoutXmlUnsafeCharacters(text);
  if (clean.length <= MAX_WORKBOOK_TEXT_LENGTH) {
    return { kind: "text", text: guardFormulaText(clean) };
  }
  tally.truncated += 1;
  const cut = clean.slice(0, MAX_WORKBOOK_TEXT_LENGTH);
  // A surrogate pair is never split: a cut that ends on its first half drops it.
  const capped = HIGH_SURROGATE_AT_END.test(cut) ? cut.slice(0, -1) : cut;
  return { kind: "text", text: guardFormulaText(capped) };
}

/** A scalar as a workbook cell. */
function scalarCell(value: DocumentScalar, timeZone: string, tally: SheetTally): WorkbookCell {
  switch (value.kind) {
    case "empty": {
      return { kind: "empty" };
    }
    case "text": {
      return textCell(value.text, tally);
    }
    case "number": {
      return { kind: "number", number: value.number };
    }
    case "boolean": {
      return { kind: "boolean", boolean: value.boolean };
    }
    case "date": {
      const serial = epochToExcelSerial(value.epochMs, timeZone);
      if (serial === null) {
        tally.outOfRangeDates += 1;
        return textCell(isoInstantText(value.epochMs), tally);
      }
      return { kind: "date", serial };
    }
  }
}

/** A formula's cached result as a workbook scalar (a date result is its serial). */
function resultScalar(value: DocumentScalar, timeZone: string): string | number | boolean | null {
  switch (value.kind) {
    case "empty": {
      return null;
    }
    case "text": {
      return withoutXmlUnsafeCharacters(value.text);
    }
    case "number": {
      return value.number;
    }
    case "boolean": {
      return value.boolean;
    }
    case "date": {
      return epochToExcelSerial(value.epochMs, timeZone);
    }
  }
}

/** A value as a workbook cell: a formula is written as a formula only when every rule allows it. */
function valueCell(
  value: DocumentValue,
  column: DocumentColumn | undefined,
  options: WorkbookSheetOptions,
  tally: SheetTally,
): WorkbookCell {
  if (value.kind !== "formula" || options.formulas === "values" || column?.formulas !== true) {
    return scalarCell(resolvedValue(value), options.timeZone, tally);
  }
  const formula = withoutXmlUnsafeCharacters(value.formula);
  if (isUnsafeFormula(formula)) {
    tally.unsafeFormulas += 1;
    return textCell(`=${formula}`, tally);
  }
  return { kind: "formula", formula, result: resultScalar(value.result, options.timeZone) };
}

/** The cells of a row. */
function rowCells(
  document: TableDocument,
  cells: readonly DocumentCell[],
  options: WorkbookSheetOptions,
  tally: SheetTally,
): WorkbookCell[] {
  return cells.map((cell: DocumentCell, index: number): WorkbookCell =>
    valueCell(cellForExport(cell, options.values), document.columns.at(index), options, tally),
  );
}

/** The cells of a labelled row (group, subtotal, totals): the label in the first cell, then the row's other cells. */
function labelledCells(
  document: TableDocument,
  label: string,
  cells: readonly DocumentCell[],
  options: WorkbookSheetOptions,
  tally: SheetTally,
): WorkbookCell[] {
  const converted = rowCells(document, cells, options, tally);
  return [textCell(label, tally), ...converted.slice(1)];
}

/** The warnings of a tally: one per kind of repair. */
function tallyWarnings(tally: SheetTally): TransferWarning[] {
  const warnings: TransferWarning[] = [];
  if (tally.truncated > 0) {
    warnings.push({
      code: "text-truncated",
      message: `${String(tally.truncated)} cell(s) were longer than ${String(MAX_WORKBOOK_TEXT_LENGTH)} characters and were cut.`,
    });
  }
  if (tally.outOfRangeDates > 0) {
    warnings.push({
      code: "date-out-of-range",
      message: `${String(tally.outOfRangeDates)} date(s) fall outside 1900–9999 and were written as ISO 8601 text.`,
    });
  }
  if (tally.unsafeFormulas > 0) {
    warnings.push({
      code: "formula-unsafe",
      message: `${String(tally.unsafeFormulas)} formula(s) reach outside the workbook and were written as text.`,
    });
  }
  return warnings;
}

/**
 * A sheet name a spreadsheet accepts and no earlier sheet has: without `[ ] : * ? / \`, no apostrophe at either end,
 * at most 31 characters, `Sheet n` when nothing is left, and ` (2)`, ` (3)`… when the name is taken (names compare
 * without case, as spreadsheets do).
 */
export function workbookSheetName(name: string, taken: ReadonlySet<string>, position: number): string {
  const cleaned = withoutXmlUnsafeCharacters(name)
    .replace(SHEET_NAME_UNSAFE, " ")
    .replace(SHEET_NAME_EDGE_APOSTROPHES, "")
    .replace(WHITESPACE_RUN, " ")
    .trim();
  const base = (cleaned.length > 0 ? cleaned : `Sheet ${String(position + 1)}`).slice(0, MAX_SHEET_NAME_LENGTH);
  let candidate = base;
  for (let copy = 2; taken.has(candidate.toLowerCase()); copy += 1) {
    const suffix = ` (${String(copy)})`;
    candidate = `${base.slice(0, MAX_SHEET_NAME_LENGTH - suffix.length)}${suffix}`;
  }
  return candidate;
}

/**
 * A table document as one sheet: the header-group rows (merged across their spans), the header row (frozen), the
 * rows with their style and outline level, and the totals. Repairs are reported as warnings.
 *
 * **Design:** pure function; no spreadsheet library is involved.
 */
export function tableDocumentToSheet(
  document: TableDocument,
  name: string,
  options: WorkbookSheetOptions,
): { readonly sheet: WorkbookSheet; readonly warnings: readonly TransferWarning[] } {
  const tally: SheetTally = { truncated: 0, outOfRangeDates: 0, unsafeFormulas: 0 };
  const rows: WorkbookRow[] = [];
  const merges: WorkbookMerge[] = [];
  for (const groupRow of document.headerGroups) {
    const cells: WorkbookCell[] = [];
    for (const group of groupRow) {
      if (group.span > 1) {
        merges.push({ row: rows.length, column: cells.length, columnSpan: group.span });
      }
      cells.push(
        textCell(group.label, tally),
        ...Array.from({ length: group.span - 1 }, (): WorkbookCell => ({ kind: "empty" })),
      );
    }
    rows.push({ style: "header-group", outlineLevel: 0, cells });
  }
  rows.push({
    style: "header",
    outlineLevel: 0,
    cells: document.columns.map((column: DocumentColumn): WorkbookCell => textCell(column.header, tally)),
  });
  const frozenRows = rows.length;
  for (const row of document.rows) {
    rows.push(
      row.kind === "data"
        ? { style: "body", outlineLevel: row.depth, cells: rowCells(document, row.cells, options, tally) }
        : { style: row.kind, outlineLevel: row.depth, cells: labelledCells(document, row.label, row.cells, options, tally) },
    );
  }
  if (document.totals !== null) {
    rows.push({
      style: "total",
      outlineLevel: 0,
      cells: labelledCells(document, document.totals.label, document.totals.cells, options, tally),
    });
  }
  return {
    sheet: {
      name,
      columnWidths: document.columns.map((column: DocumentColumn): number | null => column.widthHint),
      rows,
      merges,
      frozenRows,
      dateFormat: DEFAULT_WORKBOOK_DATE_FORMAT,
    },
    warnings: tallyWarnings(tally),
  };
}

/** One sheet to build: its name (the document's title when left out) and its document. */
export interface WorkbookSheetInput {
  readonly name?: string;
  readonly document: TableDocument;
}

/**
 * A workbook of several sheets, one per document, with names made safe and unique.
 *
 * **How to use:** `buildWorkbook([{ name: "Pivot", document: pivot }, { name: "Data", document: rows }], options)`.
 */
export function buildWorkbook(
  sheets: readonly WorkbookSheetInput[],
  options: WorkbookSheetOptions,
): { readonly workbook: WorkbookDocument; readonly warnings: readonly TransferWarning[] } {
  const taken = new Set<string>();
  const warnings: TransferWarning[] = [];
  const built = sheets.map((input: WorkbookSheetInput, position: number): WorkbookSheet => {
    const name = workbookSheetName(input.name ?? input.document.title, taken, position);
    taken.add(name.toLowerCase());
    const result = tableDocumentToSheet(input.document, name, options);
    warnings.push(...result.warnings);
    return result.sheet;
  });
  return { workbook: { sheets: built }, warnings };
}
