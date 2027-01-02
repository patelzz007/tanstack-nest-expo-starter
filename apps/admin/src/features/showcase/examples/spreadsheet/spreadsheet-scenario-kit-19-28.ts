// What the workbook scenarios (19 Category Forecast, 26 Project Budget, 28 Family Budget) share: a dataset's
// workbook turned into the Spreadsheet's props. One sheet becomes the records' sheet (`data` and `columns`), the
// others its `sheets`, each keeping the workbook's rows and columns in order, so every A1 reference a formula holds
// still names the cell it was written for. Formulas name sheets by their tab name (`LastYear!B2`), so the records'
// sheet takes its workbook sheet's name.

import type { ShowcaseWorkbook } from "@repo/contracts/showcase";
import { workbookColumn, type SpreadsheetColumn, type SpreadsheetSheetInput } from "@repo/ui/components/spreadsheet";

import type { ShowcaseColumnHint } from "@/features/showcase/utils/showcase-presentation";

import { sheetRecordOf, type SheetRowReader } from "./spreadsheet-scenario-parts";

/** What one cell of a sheet holds: a number, text, or a formula's `=` text. */
export type WorkbookCellValue = string | number | boolean | null;

/** One row of a workbook sheet: its id and its cells by column id. */
export interface WorkbookRecord {
  readonly id: string;
  readonly values: ReadonlyMap<string, WorkbookCellValue>;
}

/** One sheet of a workbook, its rows in order. */
export interface WorkbookSheetView {
  readonly id: string;
  readonly name: string;
  readonly columnIds: readonly string[];
  readonly records: readonly WorkbookRecord[];
  /** The columns with a formula in any cell. */
  readonly formulaColumns: ReadonlySet<string>;
}

/** One cell of another sheet, as `sheets` takes it. */
interface SheetCell {
  readonly columnId: string;
  readonly value: WorkbookCellValue;
}

/** One row of another sheet, as `sheets` takes it. */
interface SheetRow {
  readonly rowId: string;
  readonly values: readonly SheetCell[];
}

/** How one column of a sheet shows: its header, width, and whether it takes input. */
export interface ColumnSpecBase {
  readonly header: string;
  readonly width?: number;
  /** Cells people may not type in (the worked-out columns); a column takes input by default. */
  readonly readOnly?: boolean;
  /** What the column holds; `number` for amounts, so typed words are refused. `general` by default. */
  readonly type?: SpreadsheetColumn<WorkbookRecord>["type"];
}

/** A column of the records' sheet, with its format as written (`{ type: "currency", currency: "MYR" }`). */
export interface WorkbookColumnSpec extends ColumnSpecBase {
  readonly format?: SpreadsheetColumn<WorkbookRecord>["format"];
}

/** A column of another sheet, whose format is a parsed one: a dataset column hint's ({@link hintFormat}). */
export interface SheetColumnSpec extends ColumnSpecBase {
  readonly format?: ShowcaseColumnHint["format"];
}

/** The workbook's sheets, each with its rows' cells: numbers and text as they are, formulas as their `=` text. */
export function workbookSheets(workbook: ShowcaseWorkbook): WorkbookSheetView[] {
  const cells = new Map<string, Map<string, Map<string, WorkbookCellValue>>>();
  const formulaColumns = new Map<string, Set<string>>();
  for (const { cell, input } of workbook.cells) {
    const rows = cells.get(cell.sheetId) ?? new Map<string, Map<string, WorkbookCellValue>>();
    cells.set(cell.sheetId, rows);
    const row = rows.get(cell.rowId) ?? new Map<string, WorkbookCellValue>();
    rows.set(cell.rowId, row);
    switch (input.kind) {
      case "formula": {
        row.set(cell.columnId, input.text);
        const columns = formulaColumns.get(cell.sheetId) ?? new Set<string>();
        formulaColumns.set(cell.sheetId, columns.add(cell.columnId));
        break;
      }
      case "empty":
        row.set(cell.columnId, null);
        break;
      default:
        row.set(cell.columnId, input.value);
    }
  }
  return workbook.sheets.map((sheet): WorkbookSheetView => ({
    id: sheet.id,
    name: sheet.name,
    columnIds: sheet.columnIds,
    records: sheet.rowIds.map((rowId): WorkbookRecord => ({ id: rowId, values: cells.get(sheet.id)?.get(rowId) ?? new Map() })),
    formulaColumns: formulaColumns.get(sheet.id) ?? new Set(),
  }));
}

/** The sheet whose id is `id`; a workbook without it is a bug, found at once. */
export function sheetOf(sheets: readonly WorkbookSheetView[], id: string): WorkbookSheetView {
  const found = sheets.find((sheet): boolean => sheet.id === id);
  if (found === undefined) {
    throw new Error(`The workbook has no sheet "${id}".`);
  }
  return found;
}

/** The record's id. */
export function workbookRecordId(record: WorkbookRecord): string {
  return record.id;
}

/**
 * Reads the rows of the records' sheet the API serves (`useShowcaseWorkbookSheet`), each with `field` from the
 * dataset's row of the same id laid over its cells (a line's growth, a project's decision), or as the workbook holds
 * it for a row the dataset does not have (a total).
 */
export function joinedRecords(field: string, byId: ReadonlyMap<string, WorkbookCellValue>): SheetRowReader<WorkbookRecord> {
  return {
    parse: (row): WorkbookRecord => {
      const { id, cells } = sheetRecordOf(row);
      const joined = byId.get(id);
      return { id, values: joined === undefined ? cells : new Map([...cells, [field, joined]]) };
    },
  };
}

/** Reads the rows of the records' sheet the API serves as they are. */
export const WORKBOOK_RECORDS: SheetRowReader<WorkbookRecord> = joinedRecords("", new Map());

/** The records' sheet's columns, in the workbook's order; the first one stays in view. */
export function recordColumns(
  sheet: WorkbookSheetView,
  specs: ReadonlyMap<string, WorkbookColumnSpec>,
): SpreadsheetColumn<WorkbookRecord>[] {
  return sheet.columnIds.map((columnId, position): SpreadsheetColumn<WorkbookRecord> => {
    // A column the scenario names no spec for is headed by its id.
    const spec: WorkbookColumnSpec = specs.get(columnId) ?? { header: columnId };
    return {
      id: columnId,
      header: spec.header,
      accessor: (record: WorkbookRecord): WorkbookCellValue => record.values.get(columnId) ?? null,
      type: spec.type,
      readOnly: spec.readOnly,
      formulas: sheet.formulaColumns.has(columnId),
      format: spec.format,
      width: spec.width,
      pin: position === 0 ? "start" : undefined,
    };
  });
}

/** Another sheet of the workbook, as the Spreadsheet's `sheets` takes it. */
export function sheetInput(sheet: WorkbookSheetView, specs: ReadonlyMap<string, SheetColumnSpec>): SpreadsheetSheetInput {
  return {
    id: sheet.id,
    name: sheet.name,
    columns: sheet.columnIds.map((columnId): ReturnType<typeof workbookColumn> => {
      const spec: SheetColumnSpec = specs.get(columnId) ?? { header: columnId };
      return workbookColumn(columnId, {
        label: spec.header,
        type: spec.type ?? "general",
        readOnly: spec.readOnly ?? false,
        formulas: sheet.formulaColumns.has(columnId),
        format: spec.format ?? null,
      });
    }),
    rows: sheet.records.map((record): SheetRow => ({
      rowId: record.id,
      values: sheet.columnIds.map((columnId): SheetCell => ({ columnId, value: record.values.get(columnId) ?? null })),
    })),
  };
}

/** The format a dataset's column hint states, for a sheet column that shows the same amounts. */
export function hintFormat(hints: readonly ShowcaseColumnHint[], columnId: string): ShowcaseColumnHint["format"] {
  return hints.find((hint): boolean => hint.id === columnId)?.format;
}
