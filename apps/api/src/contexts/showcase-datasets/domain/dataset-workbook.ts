// A spreadsheet scenario's workbook (#51, D22): its sheets of row and column ids and every cell's input, held by the
// API so a sheet reads its rows from the server and a save sets its cells, as a dataset's rows are. A cell holds what
// the person typed: a number, a text, a true or false, a formula (a text that starts with `=`, kept as typed), or
// nothing. The formulas are the sheet's to work out; the API keeps the inputs. Changes live in memory until a restart.

import {
  type DatasetCellValue,
  type DatasetField,
  type DatasetJson,
  type DatasetRow,
  isDatasetNumber,
  isDatasetText,
  ShowcaseDataset,
} from "./showcase-dataset.js";

/** A cell's input: empty, a typed literal, or a formula marked as one. */
export type WorkbookCellInput =
  | { readonly kind: "empty" }
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "boolean"; readonly value: boolean }
  | { readonly kind: "formula"; readonly text: string };

/** A sheet: its id, its name, and its rows and columns in display order. */
export interface WorkbookSheet {
  readonly id: string;
  readonly name: string;
  readonly rowIds: readonly string[];
  readonly columnIds: readonly string[];
}

/** One cell's input, by its sheet's, row's and column's ids. */
export interface WorkbookCellEdit {
  readonly cell: { readonly sheetId: string; readonly rowId: string; readonly columnId: string };
  readonly input: WorkbookCellInput;
}

/** One cell a save sets, on the sheet it names. */
export interface WorkbookCellChange {
  readonly rowId: string;
  readonly columnId: string;
  readonly value: DatasetCellValue;
}

/** How a save of a sheet's cells ended. */
export type WorkbookChangeOutcome =
  | { readonly kind: "applied"; readonly changed: number }
  | { readonly kind: "missing" }
  | { readonly kind: "rejected"; readonly issue: string };

/** What a workbook is made from: its sheets and cells, and its named ranges and checks, which the API passes on. */
export interface WorkbookDefinition {
  readonly sheets: readonly WorkbookSheet[];
  readonly cells: readonly WorkbookCellEdit[];
  readonly names: DatasetJson;
  readonly checks: DatasetJson;
}

/** The key of a cell in a workbook. */
function keyOf(sheetId: string, rowId: string, columnId: string): string {
  return JSON.stringify([sheetId, rowId, columnId]);
}

/** A cell's input as a row holds it: its value, a formula as its text, and empty as `null`. */
export function cellValueOf(input: WorkbookCellInput): DatasetCellValue {
  switch (input.kind) {
    case "empty":
      return null;
    case "formula":
      return input.text;
    default:
      return input.value;
  }
}

/** The input a typed value makes: a text that starts with `=` is a formula, and `null` is empty. */
export function cellInputOf(value: DatasetCellValue): WorkbookCellInput {
  if (value === null) return { kind: "empty" };
  if (isDatasetNumber(value)) return { kind: "number", value };
  if (isDatasetText(value)) return value.startsWith("=") ? { kind: "formula", text: value } : { kind: "text", value };
  return { kind: "boolean", value };
}

/** A workbook's sheets and cell inputs, as they are now. */
export class DatasetWorkbook {
  private readonly sheets: readonly WorkbookSheet[];
  private readonly inputs = new Map<string, WorkbookCellEdit>();
  private readonly names: DatasetJson;
  private readonly checks: DatasetJson;

  public constructor({ sheets, cells, names, checks }: WorkbookDefinition) {
    this.sheets = sheets;
    this.names = names;
    this.checks = checks;
    for (const edit of cells) this.inputs.set(keyOf(edit.cell.sheetId, edit.cell.rowId, edit.cell.columnId), edit);
  }

  /** The sheet with this id, or `undefined`. */
  public sheet(sheetId: string): WorkbookSheet | undefined {
    return this.sheets.find(({ id }: WorkbookSheet): boolean => id === sheetId);
  }

  /** A sheet's rows, in its order: each its id and every column's cell as a row holds it; `null` for a missing sheet. */
  public rows(sheetId: string): DatasetRow[] | null {
    const sheet = this.sheet(sheetId);
    if (sheet === undefined) return null;
    return sheet.rowIds.map((rowId: string): DatasetRow => {
      const row: DatasetRow = { id: rowId };
      for (const columnId of sheet.columnIds) {
        const edit = this.inputs.get(keyOf(sheetId, rowId, columnId));
        row[columnId] = edit === undefined ? null : cellValueOf(edit.input);
      }
      return row;
    });
  }

  /**
   * Sets cells of one sheet, all or none: a cell off the sheet's rows or columns refuses the save, the issue naming the
   * first such cell. Answers how many cells now hold something else; a missing sheet is `missing`.
   */
  public change(sheetId: string, changes: readonly WorkbookCellChange[]): WorkbookChangeOutcome {
    const sheet = this.sheet(sheetId);
    if (sheet === undefined) return { kind: "missing" };
    const off = changes.find(
      ({ rowId, columnId }: WorkbookCellChange): boolean => !sheet.rowIds.includes(rowId) || !sheet.columnIds.includes(columnId),
    );
    if (off !== undefined) {
      return { kind: "rejected", issue: `The sheet has no cell in row "${off.rowId}", column "${off.columnId}"` };
    }
    let changed = 0;
    for (const { rowId, columnId, value } of changes) {
      const key = keyOf(sheetId, rowId, columnId);
      const input = cellInputOf(value);
      if (JSON.stringify(this.inputs.get(key)?.input ?? { kind: "empty" }) !== JSON.stringify(input)) changed += 1;
      this.inputs.set(key, { cell: { sheetId, rowId, columnId }, input });
    }
    return { kind: "applied", changed };
  }

  /** The workbook as its description carries it, with every cell as it is now. */
  public toJson(): DatasetJson {
    return {
      sheets: this.sheets.map(({ id, name, rowIds, columnIds }: WorkbookSheet): DatasetJson => ({
        id,
        name,
        rowIds: [...rowIds],
        columnIds: [...columnIds],
      })),
      cells: [...this.inputs.values()].map(({ cell, input }: WorkbookCellEdit): DatasetJson => ({
        cell: { ...cell },
        input: { ...input },
      })),
      names: this.names,
      checks: this.checks,
    };
  }
}

/** The field that keeps a sheet's rows in its order when a grid pages them: a row's place, from 0. */
export const SHEET_POSITION_FIELD = "sheetPosition";

/** The fields of a sheet's own dataset: the row id, and the row's place, by which a grid keeps the sheet's order. */
const SHEET_ID_FIELD = {
  name: "id",
  kind: "text",
  nullable: false,
  sortable: true,
  searchable: false,
  facetable: false,
  editable: false,
  options: null,
  groupable: false,
  measure: null,
} satisfies DatasetField;
const SHEET_FIELDS: readonly DatasetField[] = [SHEET_ID_FIELD, { ...SHEET_ID_FIELD, name: SHEET_POSITION_FIELD, kind: "number" }];

/**
 * A sheet's rows as a dataset of their own, each with its place, kept in the sheet's order, for a grid to page the way
 * it pages any dataset. A query may sort by these two only, and filter or search neither: a sheet names its rows by
 * position.
 */
export function sheetDataset(datasetId: string, sheetId: string, rows: readonly DatasetRow[]): ShowcaseDataset {
  return new ShowcaseDataset({
    id: `${datasetId}-${sheetId}`,
    rowId: "id",
    orderField: SHEET_POSITION_FIELD,
    fields: SHEET_FIELDS,
    rows: rows.map((row: DatasetRow, index: number): DatasetRow => ({ ...row, [SHEET_POSITION_FIELD]: index })),
  });
}

/** A paged sheet row as the sheet reads it: without its place. */
export function sheetRowOf(row: DatasetRow): DatasetRow {
  const { [SHEET_POSITION_FIELD]: _position, ...cells } = row;
  return cells;
}
