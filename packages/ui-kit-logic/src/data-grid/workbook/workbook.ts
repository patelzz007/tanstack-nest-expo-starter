// The spreadsheet's workbook (spec §5.7, answers 31, 32 and 48): the aggregate root over its sheets. Each sheet is a
// grid document (records keyed by row and column ids, a history, and the server's pending and refused transactions);
// the workbook keeps the formula engine in step with every document, so a formula on one sheet sees an edit on another.
//
// It follows CQRS. Commands (`execute`, `undo`, `redo`, `settle`, the issue choices, the sheet and name commands) change
// it and return a result or a refusal, never the read model; queries (`sheet`, `value`, `display`, `editText`,
// `resolveReference`) read it. Like the formula engine it is a mutable aggregate with a `version`, so a view subscribes
// to it once and re-reads what it shows after a change. It does no I/O: the view sends `commit` through its
// `GridCommandPort` and settles the answer here.

import { z } from "zod";

import { itemAt } from "../../list/item-at";
import { mapValue, requireMapValue } from "../../list/map-value";
import { isUnsafeFormula } from "../export/text-safety";
import type { ColumnFormat, FormatContext } from "../format/column-format";
import { a1ColumnLetters, isValidFormulaSheetName } from "../formulas/a1";
import type { FormulaCellEdit, FormulaNameDefinition, FormulaRejectionCode, FormulaSheetDefinition } from "../formulas/commands";
import { createFormulaEngine, type FormulaEngine } from "../formulas/engine";
import { offsetFormulaText, type FormulaOffset } from "../formulas/fill";
import type { FormulaFunctionRegistry } from "../formulas/functions";
import type { FormulaLimitsInput } from "../formulas/limits";
import { parseFormula } from "../formulas/parser";
import type { A1Reference } from "../formulas/syntax";
import {
  EMPTY_FORMULA_VALUE,
  formulaBooleanValue,
  formulaNumberValue,
  formulaTextValue,
  type FormulaValue,
} from "../formulas/values";
import { guardFormulaText } from "../security/formula-guard";
import type { GridRangeBounds } from "../selection/cell-selection";
import type { GridCommandContext } from "../transactions/command-handlers";
import type { GridCellAddress, GridTransaction } from "../transactions/commands";
import {
  acceptGridServerValues,
  createGridDocument,
  createGridSaveIndex,
  dismissGridIssue,
  executeGridTransaction,
  redoGridDocument,
  retryGridIssue,
  settleGridTransaction,
  undoGridDocument,
  type GridDocument,
  type GridDocumentResult,
  type GridSaveIndex,
  type GridSyncMode,
} from "../transactions/grid-document";
import {
  createGridRecordModel,
  gridCellValue,
  type GridCellValue,
  type GridRecordModel,
  type GridRowSnapshot,
} from "../transactions/record-model";
import type { GridCommandResult } from "../types/grid-command";
import {
  workbookFillKindOf,
  isWorkbookFormula,
  workbookColumn,
  workbookEditTextOf,
  workbookFormulaInputOf,
  type WorkbookColumn,
} from "./workbook-column";
import { displayWorkbookCell, type WorkbookCellDisplay } from "./workbook-display";

/** A sheet as the workbook is given it: its identity, name, columns and rows, and whether a server backs it. */
export interface SpreadsheetSheetInput {
  readonly id: string;
  readonly name: string;
  readonly columns: readonly WorkbookColumn[];
  readonly rows: readonly GridRowSnapshot[];
  /** `server` when the consumer's `GridCommandPort` saves its changes; `local` (the default) otherwise. */
  readonly mode?: GridSyncMode | undefined;
}

/** A sheet of the workbook. */
export interface SpreadsheetSheet {
  readonly id: string;
  readonly name: string;
  readonly columns: readonly WorkbookColumn[];
  readonly document: GridDocument;
}

/** How a workbook is built. */
export interface SpreadsheetWorkbookOptions {
  readonly sheets: readonly [SpreadsheetSheetInput, ...SpreadsheetSheetInput[]];
  /** Whether formula columns are worked out. Off: their text is shown as it is. */
  readonly formulas?: boolean | undefined;
  /** Steps of undo per sheet (answer 48): 100 by default. */
  readonly historyLimit?: number | undefined;
  readonly formulaLimits?: FormulaLimitsInput | undefined;
  readonly functions?: FormulaFunctionRegistry | undefined;
  readonly names?: readonly FormulaNameDefinition[] | undefined;
  /** The size of a sheet the person adds. 50 rows and 10 columns by default. */
  readonly blankSheet?: { readonly rows: number; readonly columns: number } | undefined;
}

/** Why the workbook refused a command. */
export type WorkbookRefusal =
  | { readonly ok: false; readonly reason: "unknown-sheet" | "unknown-issue" }
  | Extract<GridDocumentResult, { readonly ok: false }>;

/** What a document command gives: the changes and the transaction to send (server sheets), or a refusal. */
export type WorkbookResult =
  | { readonly ok: true; readonly changes: number; readonly commit: GridTransaction | null }
  | WorkbookRefusal;

/** What a sheet or name command gives. */
export type WorkbookStructureResult =
  | { readonly ok: true; readonly sheetId: string }
  | {
      readonly ok: false;
      readonly reason:
        | "unknown-sheet"
        | "invalid-name"
        | "duplicate-name"
        | "last-sheet"
        | "pending"
        | "no-formulas"
        | FormulaRejectionCode;
    };

/** A rectangle on one sheet, as the name box goes to it. */
export interface WorkbookReference {
  readonly sheetId: string;
  readonly bounds: GridRangeBounds;
}

const NumberSchema = z.number();
const DEFAULT_BLANK_SHEET = { rows: 50, columns: 10 };
/** The most rows or columns a sheet the person adds may have. */
const MAX_BLANK_SHEET_SIDE = 1000;

/** The key of one cell's format override. */
function cellKey(rowId: string, columnId: string): string {
  return `${rowId}\u0000${columnId}`;
}

/** The A1 address of a cell by its indices: `B3`. */
export function workbookCellAddress(rowIndex: number, columnIndex: number): string {
  return `${a1ColumnLetters(columnIndex)}${String(rowIndex + 1)}`;
}

/** The A1 address of a rectangle: `B3` for one cell, `B3:D7` for more. */
export function workbookRangeAddress(bounds: GridRangeBounds): string {
  const start = workbookCellAddress(bounds.top, bounds.left);
  return bounds.top === bounds.bottom && bounds.left === bounds.right
    ? start
    : `${start}:${workbookCellAddress(bounds.bottom, bounds.right)}`;
}

/** The cells whose value differs between two models of one sheet. Records a transaction did not touch are skipped by identity. */
function changedCells(previous: GridRecordModel, next: GridRecordModel): GridCellAddress[] {
  const changed: GridCellAddress[] = [];
  for (const rowId of new Set([...previous.rowIds, ...next.rowIds])) {
    const before = previous.records.get(rowId);
    const after = next.records.get(rowId);
    if (before === after) {
      continue;
    }
    for (const columnId of next.columnIds) {
      if ((before?.get(columnId) ?? null) !== (after?.get(columnId) ?? null)) {
        changed.push({ rowId, columnId });
      }
    }
  }
  return changed;
}

/** Whether two id lists hold the same ids in the same order. */
function sameOrder(left: readonly string[], right: readonly string[]): boolean {
  return left === right || (left.length === right.length && left.every((id, index) => right.at(index) === id));
}

/** A literal value as the formula engine would give it back. */
function literalResult(value: GridCellValue): FormulaValue {
  if (value === null || value === "") {
    return EMPTY_FORMULA_VALUE;
  }
  if (value === true || value === false) {
    return formulaBooleanValue(value);
  }
  const number = NumberSchema.safeParse(value);
  return number.success ? formulaNumberValue(number.data) : formulaTextValue(String(value));
}

/** A blank sheet's columns: A, B, C… holding General values and formulas. */
function blankColumns(count: number): WorkbookColumn[] {
  return Array.from({ length: count }, (_, index) => {
    const letters = a1ColumnLetters(index);
    return workbookColumn(letters, { label: letters, formulas: true });
  });
}

/** A side of a blank sheet: a whole number from 1 to the bound, or the default. */
function blankSide(value: number, fallback: number): number {
  return Number.isInteger(value) && value >= 1 ? Math.min(value, MAX_BLANK_SHEET_SIDE) : fallback;
}

/** The workbook: sheets, their documents and the formula engine, kept in step. Build one with `createSpreadsheetWorkbook`. */
export class SpreadsheetWorkbook {
  private readonly sheetsById = new Map<string, SpreadsheetSheet>();
  private readonly order: string[] = [];
  private readonly formats = new Map<string, Map<string, ColumnFormat>>();
  private readonly listeners = new Set<() => void>();
  private readonly engine: FormulaEngine | null;
  private readonly historyLimit: number | undefined;
  private readonly blank: { readonly rows: number; readonly columns: number };
  private changeCount = 0;
  private addedCount = 0;

  /** The configuration problems the formula engine skipped (an invalid name, say), for the caller's warnings. */
  public readonly warnings: readonly { readonly code: string; readonly message: string }[];

  public constructor(options: SpreadsheetWorkbookOptions) {
    this.historyLimit = options.historyLimit;
    const blank = options.blankSheet ?? DEFAULT_BLANK_SHEET;
    this.blank = {
      rows: blankSide(blank.rows, DEFAULT_BLANK_SHEET.rows),
      columns: blankSide(blank.columns, DEFAULT_BLANK_SHEET.columns),
    };
    const seen = new Set<string>();
    for (const input of options.sheets) {
      if (seen.has(input.id)) {
        throw new Error(`Two sheets have the id "${input.id}". Give each sheet its own id.`);
      }
      seen.add(input.id);
      this.insert(input);
    }
    this.engine =
      options.formulas === true
        ? createFormulaEngine({
            sheets: this.order.map((id) => this.engineSheet(this.requireSheet(id))),
            cells: this.order.flatMap((id) => this.engineCells(this.requireSheet(id))),
            names: options.names,
            functions: options.functions,
            limits: options.formulaLimits,
          })
        : null;
    this.warnings = this.engine?.warnings ?? [];
  }

  // ── Subscription ─────────────────────────────────────────────────────────

  /** Counts the changes, so a view knows when to read again. */
  public get version(): number {
    return this.changeCount;
  }

  /** Tells `listener` after every change; returns the call that stops it. */
  public readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return (): void => {
      this.listeners.delete(listener);
    };
  };

  // ── Queries ──────────────────────────────────────────────────────────────

  /** Whether formulas are worked out. */
  public get hasFormulas(): boolean {
    return this.engine !== null;
  }

  /** The sheets, in tab order. */
  public sheetList(): readonly SpreadsheetSheet[] {
    return this.order.map((id) => this.requireSheet(id));
  }

  /** A sheet, or `null`. */
  public sheet(sheetId: string): SpreadsheetSheet | null {
    return this.sheetsById.get(sheetId) ?? null;
  }

  /** A sheet, or the first sheet when there is none with that id (a removed sheet the view still names). */
  public sheetOrFirst(sheetId: string): SpreadsheetSheet {
    return this.sheet(sheetId) ?? this.requireSheet(itemAt(this.order, 0, ""));
  }

  /** A cell's stored value: a literal, or a formula's text. */
  public value(sheetId: string, rowId: string, columnId: string): GridCellValue {
    const sheet = this.sheet(sheetId);
    return sheet === null ? null : gridCellValue(sheet.document.model, rowId, columnId);
  }

  /** A column of a sheet, or `null`. */
  public column(sheetId: string, columnId: string): WorkbookColumn | null {
    return this.sheet(sheetId)?.columns.find((column) => column.id === columnId) ?? null;
  }

  /** Whether a cell holds a formula the engine works out. */
  public isFormula(sheetId: string, rowId: string, columnId: string): boolean {
    const column = this.column(sheetId, columnId);
    return this.engine !== null && column !== null && isWorkbookFormula(column, this.value(sheetId, rowId, columnId));
  }

  /** The value a cell shows: its formula's result, or its literal value. */
  public result(sheetId: string, rowId: string, columnId: string): FormulaValue {
    if (this.engine !== null && this.isFormula(sheetId, rowId, columnId)) {
      return this.engine.valueOf({ sheetId, rowId, columnId });
    }
    return literalResult(this.value(sheetId, rowId, columnId));
  }

  /** The format a cell is written with: its own, else its column's; `null` for the type's default. */
  public formatOf(sheetId: string, rowId: string, columnId: string): ColumnFormat | null {
    return this.formats.get(sheetId)?.get(cellKey(rowId, columnId)) ?? this.column(sheetId, columnId)?.format ?? null;
  }

  /** What a cell shows, in `context`'s locale and zone. */
  public display(sheetId: string, rowId: string, columnId: string, context: FormatContext): WorkbookCellDisplay {
    const column = this.column(sheetId, columnId) ?? workbookColumn(columnId);
    return displayWorkbookCell({
      column,
      value: this.value(sheetId, rowId, columnId),
      result: this.engine !== null && this.isFormula(sheetId, rowId, columnId) ? this.result(sheetId, rowId, columnId) : null,
      format: this.formatOf(sheetId, rowId, columnId),
      context,
    });
  }

  /** The text the editor and the formula bar open with: a formula with its references in the current order. */
  public editText(sheetId: string, rowId: string, columnId: string): string {
    const column = this.column(sheetId, columnId);
    if (column === null) {
      return "";
    }
    if (this.engine !== null && this.isFormula(sheetId, rowId, columnId)) {
      return this.engine.editTextOf({ sheetId, rowId, columnId });
    }
    return workbookEditTextOf(column, this.value(sheetId, rowId, columnId));
  }

  /**
   * The text a copy puts on the clipboard: a formula's edit text, so it pastes as a formula; any other cell's edit text
   * through the grid's one formula guard, so text that a spreadsheet would run pastes as text (spec §10). A formula
   * that reaches outside the workbook (`WEBSERVICE`, `HYPERLINK`, a DDE call) is guarded too, as the XLSX export does.
   */
  public clipboardText(sheetId: string, rowId: string, columnId: string): string {
    const text = this.editText(sheetId, rowId, columnId);
    const formula = this.engine !== null && this.isFormula(sheetId, rowId, columnId);
    return formula && !isUnsafeFormula(text) ? text : guardFormulaText(text);
  }

  /** The save marks of a sheet's cells and rows. */
  public saveIndex(sheetId: string): GridSaveIndex | null {
    const sheet = this.sheet(sheetId);
    return sheet === null ? null : createGridSaveIndex(sheet.document);
  }

  /** The named ranges, with their references as written now. Empty without formulas. */
  public names(): readonly FormulaNameDefinition[] {
    return this.engine?.nameList() ?? [];
  }

  /** A formula moved by an offset, as a fill or a paste writes it; the text itself without formulas. */
  public shiftFormula(text: string, offset: FormulaOffset): string {
    return this.engine === null ? text : offsetFormulaText(text, offset, this.engine.limits);
  }

  /** What the command handlers need for a sheet: how each column fills, and how a formula moves. */
  public commandContext(sheetId: string): GridCommandContext {
    const columns = new Map((this.sheet(sheetId)?.columns ?? []).map((column) => [column.id, column]));
    return {
      fillKind: (columnId) => workbookFillKindOf(mapValue(columns, columnId, workbookColumn(columnId))),
      formulaFiller: this.engine === null ? undefined : { shift: (formula, offset) => this.shiftFormula(formula, offset) },
    };
  }

  /**
   * The rectangle the name box names, read on `sheetId`: an address (`B3`, `B3:D7`, `Rates!A1`) or a named range.
   * `null` when the text names nothing on a sheet that exists.
   */
  public resolveReference(sheetId: string, text: string): WorkbookReference | null {
    const parsed = parseFormula(`=${text.trim()}`);
    if (!parsed.ok) {
      return null;
    }
    const { expression } = parsed;
    switch (expression.kind) {
      case "reference":
        return this.boundsOf(sheetId, expression.reference, expression.reference);
      case "range":
        return this.boundsOf(sheetId, expression.start, expression.end);
      case "name": {
        const name = this.names().find((candidate) => candidate.name.toUpperCase() === expression.name.toUpperCase());
        // A name's reference is always an address, so this reads one level only.
        return name === undefined ? null : this.resolveReference(name.sheetId, name.reference);
      }
      default:
        return null;
    }
  }

  // ── Document commands ────────────────────────────────────────────────────

  /** Applies a transaction to a sheet: at once on a local sheet, optimistically on a server sheet (then send `commit`). */
  public execute(sheetId: string, transaction: GridTransaction): WorkbookResult {
    return this.change(sheetId, (sheet) => executeGridTransaction(sheet.document, transaction, this.commandContext(sheetId)));
  }

  /** Undo on a sheet: a compensating transaction on a server sheet, refused while anything is pending. */
  public undo(sheetId: string, transactionId: string): WorkbookResult {
    return this.change(sheetId, (sheet) => undoGridDocument(sheet.document, this.commandContext(sheetId), transactionId));
  }

  /** Redo on a sheet. */
  public redo(sheetId: string, transactionId: string): WorkbookResult {
    return this.change(sheetId, (sheet) => redoGridDocument(sheet.document, this.commandContext(sheetId), transactionId));
  }

  /** Records the server's answer to a sent transaction: applied, or rolled back with the person's input kept as an issue. */
  public settle(sheetId: string, transactionId: string, result: GridCommandResult): void {
    const sheet = this.sheet(sheetId);
    if (sheet !== null) {
      this.replaceDocument(sheet, settleGridTransaction(sheet.document, transactionId, result, this.commandContext(sheetId)));
    }
  }

  /** Sends a refused transaction again with the person's values ("try again", or "keep mine" after a conflict). */
  public retry(sheetId: string, issueTransactionId: string, transactionId: string): WorkbookResult {
    return this.change(
      sheetId,
      (sheet) =>
        retryGridIssue(sheet.document, issueTransactionId, this.commandContext(sheetId), transactionId) ?? {
          ok: false,
          reason: "unknown-issue",
        },
    );
  }

  /** "Keep theirs" after a conflict: the server's values stay. `false` when there is no such conflict. */
  public keepTheirs(sheetId: string, issueTransactionId: string): boolean {
    const sheet = this.sheet(sheetId);
    const next = sheet === null ? null : acceptGridServerValues(sheet.document, issueTransactionId, this.commandContext(sheetId));
    if (sheet === null || next === null) {
      return false;
    }
    this.replaceDocument(sheet, next);
    return true;
  }

  /** Lets an issue go: the person chose to drop their input. */
  public dismiss(sheetId: string, issueTransactionId: string): void {
    const sheet = this.sheet(sheetId);
    if (sheet !== null) {
      this.replaceDocument(sheet, dismissGridIssue(sheet.document, issueTransactionId));
    }
  }

  /**
   * New rows for a sheet (the consumer's `data` changed). When they hold what the sheet already shows, nothing changes
   * and the history stays; otherwise the sheet starts again from them, without history. `false` when nothing changed.
   */
  public replaceRows(sheetId: string, rows: readonly GridRowSnapshot[]): boolean {
    const sheet = this.sheet(sheetId);
    if (sheet === null) {
      return false;
    }
    const model = createGridRecordModel(
      sheet.columns.map((column) => column.id),
      rows,
    );
    if (changedCells(sheet.document.model, model).length === 0 && sameOrder(sheet.document.model.rowIds, model.rowIds)) {
      return false;
    }
    this.replaceDocument(sheet, createGridDocument(model, { mode: sheet.document.mode, historyLimit: this.historyLimit }));
    return true;
  }

  /** Gives cells their own format, or takes it away (`null`). Formats are presentation, outside the undo history. */
  public setCellFormat(sheetId: string, cells: readonly GridCellAddress[], format: ColumnFormat | null): void {
    const formats = this.formats.get(sheetId);
    if (formats === undefined) {
      return;
    }
    for (const cell of cells) {
      if (format === null) {
        formats.delete(cellKey(cell.rowId, cell.columnId));
      } else {
        formats.set(cellKey(cell.rowId, cell.columnId), format);
      }
    }
    this.bump();
  }

  // ── Sheet and name commands ──────────────────────────────────────────────

  /** Adds a blank sheet at the end, named `Sheet2`, `Sheet3`… */
  public addSheet(): SpreadsheetSheet {
    let number = this.order.length + 1;
    while (this.nameTaken(`Sheet${String(number)}`, null)) {
      number += 1;
    }
    this.addedCount += 1;
    while (this.sheetsById.has(`sheet-${String(this.addedCount)}`)) {
      this.addedCount += 1;
    }
    const id = `sheet-${String(this.addedCount)}`;
    const name = `Sheet${String(number)}`;
    const columns = blankColumns(this.blank.columns);
    const rows = Array.from({ length: this.blank.rows }, (_, index): GridRowSnapshot => ({
      rowId: `row-${String(index + 1)}`,
      values: [],
    }));
    const sheet = this.insert({ id, name, columns, rows });
    this.engine?.execute({ kind: "add-sheet", sheet: this.engineSheet(sheet) });
    this.bump();
    return sheet;
  }

  /** Renames a sheet; every formula that names it follows. */
  public renameSheet(sheetId: string, name: string): WorkbookStructureResult {
    const sheet = this.sheet(sheetId);
    const trimmed = name.trim();
    if (sheet === null) {
      return { ok: false, reason: "unknown-sheet" };
    }
    if (!isValidFormulaSheetName(trimmed)) {
      return { ok: false, reason: "invalid-name" };
    }
    if (this.nameTaken(trimmed, sheetId)) {
      return { ok: false, reason: "duplicate-name" };
    }
    this.engine?.execute({ kind: "rename-sheet", sheetId, name: trimmed });
    this.sheetsById.set(sheetId, { ...sheet, name: trimmed });
    this.bump();
    return { ok: true, sheetId };
  }

  /**
   * Removes a sheet; formulas that read it give `#REF!`. The last sheet, or one with unsaved changes, stays. The result
   * names the sheet before it (or the new first sheet), which the view shows next.
   */
  public removeSheet(sheetId: string): WorkbookStructureResult {
    const sheet = this.sheet(sheetId);
    if (sheet === null) {
      return { ok: false, reason: "unknown-sheet" };
    }
    if (this.order.length === 1) {
      return { ok: false, reason: "last-sheet" };
    }
    if (sheet.document.pending.length > 0) {
      return { ok: false, reason: "pending" };
    }
    this.engine?.execute({ kind: "remove-sheet", sheetId });
    this.sheetsById.delete(sheetId);
    this.formats.delete(sheetId);
    const index = this.order.indexOf(sheetId);
    this.order.splice(index, 1);
    this.bump();
    return { ok: true, sheetId: itemAt(this.order, Math.max(0, index - 1), "") };
  }

  /** Names a range (`Rates` for `$B$2:$B$9`), read on `sheetId`. Needs formulas. */
  public defineName(name: string, sheetId: string, reference: string): WorkbookStructureResult {
    if (this.engine === null) {
      return { ok: false, reason: "no-formulas" };
    }
    const result = this.engine.execute({ kind: "define-name", definition: { name, sheetId, reference } });
    if (!result.ok) {
      return { ok: false, reason: result.rejection.code };
    }
    this.bump();
    return { ok: true, sheetId };
  }

  // ── Internals ────────────────────────────────────────────────────────────

  /** A sheet that is known to exist. */
  private requireSheet(sheetId: string): SpreadsheetSheet {
    return requireMapValue(this.sheetsById, sheetId, "sheet");
  }

  /** The sheet with a name, in any case, or `null`. */
  private sheetNamed(name: string): SpreadsheetSheet | null {
    return this.sheetList().find((sheet) => sheet.name.toUpperCase() === name.toUpperCase()) ?? null;
  }

  /** Whether another sheet already has a name, in any case. */
  private nameTaken(name: string, exceptSheetId: string | null): boolean {
    return this.order.some((id) => id !== exceptSheetId && this.requireSheet(id).name.toUpperCase() === name.toUpperCase());
  }

  /** Adds a sheet to the end of the order. */
  private insert(input: SpreadsheetSheetInput): SpreadsheetSheet {
    const model = createGridRecordModel(
      input.columns.map((column) => column.id),
      input.rows,
    );
    const sheet: SpreadsheetSheet = {
      id: input.id,
      name: input.name,
      columns: input.columns,
      document: createGridDocument(model, { mode: input.mode ?? "local", historyLimit: this.historyLimit }),
    };
    this.sheetsById.set(sheet.id, sheet);
    this.order.push(sheet.id);
    this.formats.set(sheet.id, new Map());
    return sheet;
  }

  /** A sheet as the formula engine lays it out. */
  private engineSheet(sheet: SpreadsheetSheet): FormulaSheetDefinition {
    return { id: sheet.id, name: sheet.name, rowIds: sheet.document.model.rowIds, columnIds: sheet.document.model.columnIds };
  }

  /** The engine inputs of every cell of a sheet that holds a value. */
  private engineCells(sheet: SpreadsheetSheet): FormulaCellEdit[] {
    const { model } = sheet.document;
    return sheet.columns.flatMap((column) =>
      model.rowIds.flatMap((rowId): FormulaCellEdit[] => {
        const value = gridCellValue(model, rowId, column.id);
        return value === null
          ? []
          : [{ cell: { sheetId: sheet.id, rowId, columnId: column.id }, input: workbookFormulaInputOf(column, value) }];
      }),
    );
  }

  /** Runs a document command on a sheet, and keeps the result when it applied. */
  private change(sheetId: string, run: (sheet: SpreadsheetSheet) => GridDocumentResult | WorkbookRefusal): WorkbookResult {
    const sheet = this.sheet(sheetId);
    if (sheet === null) {
      return { ok: false, reason: "unknown-sheet" };
    }
    const result = run(sheet);
    if (!result.ok) {
      return result;
    }
    this.replaceDocument(sheet, result.document);
    return { ok: true, changes: result.changes.length, commit: result.commit };
  }

  /** A sheet's new document, with the formula engine told of every cell (and row order) that changed. */
  private replaceDocument(sheet: SpreadsheetSheet, document: GridDocument): void {
    const previous = sheet.document.model;
    const next = document.model;
    this.sheetsById.set(sheet.id, { ...sheet, document });
    if (this.engine !== null && previous !== next) {
      if (!sameOrder(previous.rowIds, next.rowIds)) {
        this.engine.execute({ kind: "set-row-order", sheetId: sheet.id, rowIds: next.rowIds });
      }
      const columns = new Map(sheet.columns.map((column) => [column.id, column]));
      const edits = changedCells(previous, next).map((cell): FormulaCellEdit => ({
        cell: { sheetId: sheet.id, rowId: cell.rowId, columnId: cell.columnId },
        input: workbookFormulaInputOf(
          mapValue(columns, cell.columnId, workbookColumn(cell.columnId)),
          gridCellValue(next, cell.rowId, cell.columnId),
        ),
      }));
      if (edits.length > 0) {
        this.engine.execute({ kind: "set-cell-inputs", edits });
      }
    }
    this.bump();
  }

  /** The bounds of a reference's corners on their sheet, or `null` when a corner is past the sheet. */
  private boundsOf(sheetId: string, start: A1Reference, end: A1Reference): WorkbookReference | null {
    const target = start.sheet === null ? this.sheet(sheetId) : this.sheetNamed(start.sheet);
    if (target === null) {
      return null;
    }
    const { rowIds, columnIds } = target.document.model;
    const bounds = {
      top: Math.min(start.row, end.row),
      bottom: Math.max(start.row, end.row),
      left: Math.min(start.column, end.column),
      right: Math.max(start.column, end.column),
    };
    return bounds.bottom < rowIds.length && bounds.right < columnIds.length ? { sheetId: target.id, bounds } : null;
  }

  /** One more change: listeners re-read. */
  private bump(): void {
    this.changeCount += 1;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/** A workbook of these sheets. Two sheets with one id throw (answer 7); so do duplicate row or column ids. */
export function createSpreadsheetWorkbook(options: SpreadsheetWorkbookOptions): SpreadsheetWorkbook {
  return new SpreadsheetWorkbook(options);
}
