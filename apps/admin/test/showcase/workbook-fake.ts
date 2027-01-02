// The workbooks of the showcase's fake API (#51, D22): a dataset's workbook, as its description holds it, read as a
// sheet's rows in the sheet's order and its cells set by a sheet's save, as the API does in memory. The description
// then carries the workbook as the saves left it. A test that gives no description has no workbooks.

import type {
  GridPage,
  GridQuery,
  ShowcaseCellChange,
  ShowcaseCellValue,
  ShowcaseDatasetMeta,
  ShowcaseRow,
} from "@repo/contracts";
import { type ShowcaseWorkbook, type ShowcaseWorkbookCellInput, ShowcaseWorkbookSchema } from "@repo/contracts/showcase";
import { z } from "zod";

import { pageOf } from "./stored-showcase-data";

/** A cell's input, as a workbook holds it. */
type CellInput = ShowcaseWorkbookCellInput;

/** One cell's input with its place. */
interface CellEdit {
  readonly cell: { readonly sheetId: string; readonly rowId: string; readonly columnId: string };
  readonly input: CellInput;
}

const NumberSchema = z.number();

/** The key of a cell in a workbook. */
function keyOf(sheetId: string, rowId: string, columnId: string): string {
  return JSON.stringify([sheetId, rowId, columnId]);
}

/** A cell's input as a sheet row holds it: a formula as its `=` text, empty as `null`. */
function valueOf(input: CellInput): ShowcaseCellValue {
  switch (input.kind) {
    case "empty":
      return null;
    case "formula":
      return input.text;
    default:
      return input.value;
  }
}

/** The input a saved value makes: a text that starts with `=` is a formula, and `null` is empty. */
function inputOf(value: ShowcaseCellValue): CellInput {
  if (value === null) return { kind: "empty" };
  if (value === true || value === false) return { kind: "boolean", value };
  const number = NumberSchema.safeParse(value);
  if (number.success) return { kind: "number", value: number.data };
  const text = String(value);
  return text.startsWith("=") ? { kind: "formula", text } : { kind: "text", value: text };
}

/** How a save of a sheet's cells ended. */
export type CellsSaved =
  | { readonly kind: "applied"; readonly changed: number }
  | { readonly kind: "rejected"; readonly issue: string };

/** One dataset's workbook, as the saves left it. */
class LiveWorkbook {
  private readonly cells = new Map<string, CellEdit>();

  public constructor(private readonly workbook: ShowcaseWorkbook) {
    for (const edit of workbook.cells) this.cells.set(keyOf(edit.cell.sheetId, edit.cell.rowId, edit.cell.columnId), edit);
  }

  /** A sheet's rows in its order, or `null` for a sheet the workbook does not have. */
  public rows(sheetId: string): ShowcaseRow[] | null {
    const sheet = this.workbook.sheets.find(({ id }): boolean => id === sheetId);
    if (sheet === undefined) return null;
    return sheet.rowIds.map((rowId: string): ShowcaseRow => {
      const row: ShowcaseRow = { id: rowId };
      for (const columnId of sheet.columnIds) {
        const edit = this.cells.get(keyOf(sheetId, rowId, columnId));
        row[columnId] = edit === undefined ? null : valueOf(edit.input);
      }
      return row;
    });
  }

  /** Sets a save's cells, all or none: refused, naming the first cell off the sheet; `null` for a missing sheet. */
  public change(sheetId: string, changes: readonly ShowcaseCellChange[]): CellsSaved | null {
    const sheet = this.workbook.sheets.find(({ id }): boolean => id === sheetId);
    if (sheet === undefined) return null;
    const off = changes.find(
      ({ rowId, columnId }): boolean => !sheet.rowIds.includes(rowId) || !sheet.columnIds.includes(columnId),
    );
    if (off !== undefined)
      return { kind: "rejected", issue: `The sheet has no cell in row "${off.rowId}", column "${off.columnId}"` };
    for (const { rowId, columnId, value } of changes) {
      this.cells.set(keyOf(sheetId, rowId, columnId), { cell: { sheetId, rowId, columnId }, input: inputOf(value) });
    }
    return { kind: "applied", changed: changes.length };
  }

  /** The workbook with every cell as it is now. */
  public toWorkbook(): ShowcaseWorkbook {
    return { ...this.workbook, cells: [...this.cells.values()] };
  }
}

/** The workbooks of the datasets a fake describes, each read from its description the first time it is asked for. */
export class FakeWorkbooks {
  private readonly held = new Map<string, LiveWorkbook | null>();

  /** @param metaOf The dataset's description as the fake answers it, or `null` for a dataset it does not know. */
  public constructor(private readonly metaOf: (datasetId: string) => ShowcaseDatasetMeta | null) {}

  /** The description, with its workbook as the saves left it. */
  public meta(datasetId: string): ShowcaseDatasetMeta | null {
    const meta = this.metaOf(datasetId);
    const workbook = this.workbookOf(datasetId);
    return meta === null || workbook === null ? meta : { ...meta, workbook: workbook.toWorkbook() };
  }

  /** The page of a sheet a query asks for, in the sheet's order, or `null` when there is no such sheet. */
  public page(datasetId: string, sheetId: string, query: GridQuery): GridPage<ShowcaseRow> | null {
    const rows = this.workbookOf(datasetId)?.rows(sheetId) ?? null;
    return rows === null ? null : pageOf(rows, { ...query, sorting: [], filter: null, search: "" });
  }

  /** Sets a save's cells: how many, or the refusal; `null` when there is no such sheet. */
  public change(datasetId: string, sheetId: string, changes: readonly ShowcaseCellChange[]): CellsSaved | null {
    return this.workbookOf(datasetId)?.change(sheetId, changes) ?? null;
  }

  /** The dataset's workbook as the saves left it, or `null` when its description holds none. */
  private workbookOf(datasetId: string): LiveWorkbook | null {
    if (!this.held.has(datasetId)) {
      const parsed = ShowcaseWorkbookSchema.safeParse(this.metaOf(datasetId)?.workbook ?? null);
      this.held.set(datasetId, parsed.success ? new LiveWorkbook(parsed.data) : null);
    }
    return this.held.get(datasetId) ?? null;
  }
}
