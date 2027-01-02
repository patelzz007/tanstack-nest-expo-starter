// The ExcelJS adapter of the grid's `WorkbookWriter` and `WorkbookReader` ports (ADR draft: ExcelJS for XLSX, web
// only). The domain builds the workbook model, with the security rules already applied; this file only turns the
// model into ExcelJS calls and back. ExcelJS is loaded with a dynamic import() when a workbook is first written or
// read, so it never enters a page's first bundle. Dates are written as 1900-system serial numbers with a date number
// format (the domain chose the serial in the export's zone); on reading, ExcelJS gives a date-formatted number back as
// a `Date` whose UTC fields are the wall clock, which is turned back into the same serial.

import {
  serialOfLibraryDate,
  type ReadWorkbook,
  type ReadWorkbookSheet,
  type WorkbookCell,
  type WorkbookDocument,
  type WorkbookReader,
  type WorkbookRow,
  type WorkbookRowStyle,
  type WorkbookSheet,
  type WorkbookWriter,
} from "@repo/ui-kit-logic";
import type { Cell, Workbook, Worksheet } from "exceljs";
import { z } from "zod";

/** The ExcelJS workbook class. */
export type ExcelJsWorkbookClass = new () => Workbook;

/** Loads the ExcelJS workbook class. */
export type ExcelJsLoader = () => Promise<ExcelJsWorkbookClass>;

/**
 * Loads ExcelJS with a dynamic import(). ExcelJS is CommonJS: its classes are on the module's default export, both
 * under Vite and in Node.
 */
export async function loadExcelJs(): Promise<ExcelJsWorkbookClass> {
  const module = await import("exceljs");
  return module.default.Workbook;
}

/** Excel's deepest outline level. */
const MAX_OUTLINE_LEVEL = 7;

/** The fill of header rows: a light grey. */
const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F2F2" } } satisfies Cell["fill"];

/** The error of a cancelled workbook. */
function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) {
    throw new Error("The workbook was cancelled.");
  }
}

/** Sets a cell from the model. Dates get the sheet's date format; formulas keep their cached result when there is one. */
function setCell(cell: Cell, value: WorkbookCell, dateFormat: string): void {
  switch (value.kind) {
    case "empty": {
      return;
    }
    case "text": {
      cell.value = value.text;
      return;
    }
    case "number": {
      cell.value = value.number;
      return;
    }
    case "boolean": {
      cell.value = value.boolean;
      return;
    }
    case "date": {
      cell.value = value.serial;
      cell.numFmt = dateFormat;
      return;
    }
    case "formula": {
      cell.value = value.result === null ? { formula: value.formula } : { formula: value.formula, result: value.result };
    }
  }
}

/** Styles a row by what it is: header rows bold on grey, group and total rows bold, subtotals italic. */
function styleRow(worksheet: Worksheet, rowNumber: number, style: WorkbookRowStyle): void {
  const row = worksheet.getRow(rowNumber);
  switch (style) {
    case "header-group":
    case "header": {
      row.font = { bold: true };
      row.eachCell((cell: Cell): void => {
        cell.fill = HEADER_FILL;
      });
      return;
    }
    case "group":
    case "total": {
      row.font = { bold: true };
      return;
    }
    case "subtotal": {
      row.font = { italic: true };
      return;
    }
    case "body": {
      return;
    }
  }
}

/** Writes one sheet of the model into the workbook. */
function writeSheet(workbook: Workbook, sheet: WorkbookSheet): void {
  const worksheet = workbook.addWorksheet(sheet.name, {
    views: sheet.frozenRows > 0 ? [{ state: "frozen", ySplit: sheet.frozenRows }] : [],
  });
  for (const [index, width] of sheet.columnWidths.entries()) {
    if (width !== null) {
      worksheet.getColumn(index + 1).width = width;
    }
  }
  for (const [index, row] of sheet.rows.entries()) {
    writeRow(worksheet, index + 1, row, sheet.dateFormat);
  }
  for (const merge of sheet.merges) {
    worksheet.mergeCells(merge.row + 1, merge.column + 1, merge.row + 1, merge.column + merge.columnSpan);
  }
}

/** Writes one row of the model. */
function writeRow(worksheet: Worksheet, rowNumber: number, row: WorkbookRow, dateFormat: string): void {
  const target = worksheet.getRow(rowNumber);
  for (const [index, cell] of row.cells.entries()) {
    setCell(target.getCell(index + 1), cell, dateFormat);
  }
  if (row.outlineLevel > 0) {
    target.outlineLevel = Math.min(MAX_OUTLINE_LEVEL, row.outlineLevel);
  }
  styleRow(worksheet, rowNumber, row.style);
}

/**
 * The ExcelJS workbook writer.
 *
 * **How to use:** `xlsxExportWriter(createExcelJsWorkbookWriter())` from `@repo/ui-kit-logic`.
 * **Design:** adapter of the `WorkbookWriter` port; `load` is injectable for tests.
 */
export function createExcelJsWorkbookWriter(load: ExcelJsLoader = loadExcelJs): WorkbookWriter {
  return {
    write: async (document: WorkbookDocument, signal?: AbortSignal): Promise<Uint8Array> => {
      throwIfAborted(signal);
      const WorkbookClass = await load();
      throwIfAborted(signal);
      const workbook = new WorkbookClass();
      for (const sheet of document.sheets) {
        writeSheet(workbook, sheet);
      }
      // ExcelJS types its buffers as ArrayBuffers; in Node they are Buffers. Either way the bytes are copied out.
      const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
      throwIfAborted(signal);
      return bytes;
    },
  };
}

/** A formula's cached result as ExcelJS gives it. */
const ResultSchema = z.union([z.number(), z.string(), z.boolean(), z.date(), z.object({ error: z.string() })]).optional();

/** What a cell's value is, as ExcelJS gives it. */
const CellValueSchema = z.union([
  z.null(),
  z.undefined(),
  z.number().transform((number: number): WorkbookCell => ({ kind: "number", number })),
  z.string().transform((text: string): WorkbookCell => ({ kind: "text", text })),
  z.boolean().transform((boolean: boolean): WorkbookCell => ({ kind: "boolean", boolean })),
  z.date().transform((date: Date): WorkbookCell => ({ kind: "date", serial: serialOfLibraryDate(date.getTime()) })),
  z
    .object({ richText: z.array(z.object({ text: z.string() })) })
    .transform((value): WorkbookCell => ({ kind: "text", text: value.richText.map((run) => run.text).join("") })),
  z
    .object({ formula: z.string(), result: ResultSchema })
    .transform((value): WorkbookCell => formulaCell(value.formula, value.result)),
  z.object({ text: z.string(), hyperlink: z.string() }).transform((value): WorkbookCell => ({ kind: "text", text: value.text })),
  z.object({ error: z.string() }).transform((value): WorkbookCell => ({ kind: "text", text: value.error })),
]);

/** A formula's cached result as a workbook scalar (a date result becomes its serial, an error none). */
function resultScalar(result: z.output<typeof ResultSchema>): string | number | boolean | null {
  const parsed = z
    .union([z.number(), z.string(), z.boolean(), z.date().transform((date: Date): number => serialOfLibraryDate(date.getTime()))])
    .safeParse(result);
  return parsed.success ? parsed.data : null;
}

/** A formula cell. */
function formulaCell(formula: string, result: z.output<typeof ResultSchema>): WorkbookCell {
  return { kind: "formula", formula, result: resultScalar(result) };
}

/** A cell that shares the formula of another (its value names the master cell, not the formula). */
const SharedFormulaSchema = z.object({ sharedFormula: z.string(), result: ResultSchema });

/**
 * A cell of a sheet as the model's cell. A merged cell other than the first of its range is empty; a shared formula
 * is read as the formula of this cell.
 */
function readCell(cell: Cell): WorkbookCell {
  if (cell.isMerged && cell.master.address !== cell.address) {
    return { kind: "empty" };
  }
  const shared = SharedFormulaSchema.safeParse(cell.value);
  if (shared.success) {
    // ExcelJS translates the master formula to this cell.
    return formulaCell(cell.formula, shared.data.result);
  }
  const parsed = CellValueSchema.safeParse(cell.value);
  if (!parsed.success || parsed.data === null || parsed.data === undefined) {
    return { kind: "empty" };
  }
  return parsed.data;
}

/** A worksheet as the model's rows. */
function readSheet(worksheet: Worksheet): ReadWorkbookSheet {
  const rows: WorkbookCell[][] = [];
  for (let rowNumber = 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const cells: WorkbookCell[] = [];
    for (let column = 1; column <= worksheet.columnCount; column += 1) {
      cells.push(readCell(row.getCell(column)));
    }
    rows.push(cells);
  }
  return { name: worksheet.name, rows };
}

/**
 * The ExcelJS workbook reader.
 *
 * **How to use:** `workbookImportParser(createExcelJsWorkbookReader())` from `@repo/ui-kit-logic`.
 * **Design:** adapter of the `WorkbookReader` port; formulas are read with their cached results, never evaluated.
 */
export function createExcelJsWorkbookReader(load: ExcelJsLoader = loadExcelJs): WorkbookReader {
  return {
    read: async (bytes: Uint8Array, signal?: AbortSignal): Promise<ReadWorkbook> => {
      throwIfAborted(signal);
      const WorkbookClass = await load();
      const workbook = new WorkbookClass();
      await workbook.xlsx.load(new Uint8Array(bytes).buffer);
      throwIfAborted(signal);
      return { sheets: workbook.worksheets.map(readSheet) };
    },
  };
}
