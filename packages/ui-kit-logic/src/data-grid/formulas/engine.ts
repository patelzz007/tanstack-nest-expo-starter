// The formula engine: the aggregate root of a workbook's sheets, cells and named ranges. Cells are keyed by stable
// identity (sheet, row and column ids), and formulas hold references bound to those ids, so sorting, moving or
// inserting rows never re-binds a formula; A1 text is worked out from the current order only for display and editing.
//
// Writes are commands (`execute`), reads are queries (`valueOf`, `editTextOf`, …). A cell edit recalculates only the
// cells that depend on it, in dependency order; cells on a cycle give `#CYCLE!`. A layout change (rows, columns,
// sheets) recalculates every formula, since ranges then cover other cells. No I/O and no ports: state in memory.

import { requireMapValue } from "../../list/map-value";
import { isFormulaLogicalLiteral, isValidFormulaSheetName, looksLikeA1Reference } from "./a1";
import {
  formulaRejection,
  type FormulaCellEdit,
  type FormulaCellId,
  type FormulaCommand,
  type FormulaCommandResult,
  type FormulaNameDefinition,
  type FormulaRejection,
  type FormulaSheetDefinition,
} from "./commands";
import { formulaError, type FormulaErrorValue } from "./errors";
import { evaluateFormula, type FormulaCellsOutcome, type FormulaEvaluationContext } from "./evaluator";
import { offsetFormulaText } from "./fill";
import { DEFAULT_FORMULA_FUNCTIONS } from "./functions";
import type { FormulaFunctionRegistry } from "./functions";
import { orderFormulaEvaluation } from "./graph";
import {
  EMPTY_FORMULA_CELL_INPUT,
  formulaEditorTextOf,
  formulaLiteralValue,
  type FormulaCellInput,
  type FormulaLiteralInput,
} from "./input";
import { resolveFormulaLimits, type FormulaLimits, type FormulaLimitsInput } from "./limits";
import { parseFormula, type FormulaParseOutcome } from "./parser";
import { printA1Formula, writeA1Reference } from "./printer";
import {
  collectFormulaReferences,
  mapFormulaReferences,
  type A1FormulaExpression,
  type A1Reference,
  type FormulaExpression,
  type FormulaReferences,
} from "./syntax";
import { EMPTY_FORMULA_VALUE, formatFormulaValue, sameFormulaValue, type FormulaValue } from "./values";

/** A reference bound to identities: which sheet, row and column, whether it named its sheet, and its `$` pins. */
export interface BoundCellReference {
  readonly sheetId: string;
  /** Whether the formula wrote the sheet (`Sheet2!A1`), so the editor writes it too. */
  readonly qualified: boolean;
  readonly rowId: string;
  readonly columnId: string;
  readonly absoluteRow: boolean;
  readonly absoluteColumn: boolean;
}

/** A formula tree whose references are bound to identities. */
export type BoundFormulaExpression = FormulaExpression<BoundCellReference>;

/** Thrown at construction for duplicate ids, which would corrupt every cell keyed by them. Nothing else throws. */
export class FormulaEngineConfigurationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "FormulaEngineConfigurationError";
  }
}

/** How to build an engine. */
export interface FormulaEngineOptions {
  readonly sheets?: readonly FormulaSheetDefinition[];
  readonly names?: readonly FormulaNameDefinition[];
  readonly cells?: readonly FormulaCellEdit[];
  /** The functions formulas may call; the first release's fourteen when left out. */
  readonly functions?: FormulaFunctionRegistry;
  readonly limits?: FormulaLimitsInput;
  /** How many parsed formula texts to keep, so a text met again (a fill, a re-entry) is not parsed again. */
  readonly parseCacheSize?: number;
}

/** A range between two bound corners on one sheet. */
interface BoundRange {
  readonly start: BoundCellReference;
  readonly end: BoundCellReference;
}

/** A named range as stored. */
interface StoredName extends BoundRange {
  readonly name: string;
  readonly sheetId: string;
}

/** A sheet's layout, with indexes from id to position. */
interface SheetState {
  readonly id: string;
  name: string;
  rowIds: readonly string[];
  columnIds: readonly string[];
  rowIndex: ReadonlyMap<string, number>;
  columnIndex: ReadonlyMap<string, number>;
}

/** What a formula depends on: cells by key, ranges (its own and its names' targets), and the names it uses. */
interface Dependencies {
  readonly references: readonly string[];
  readonly ranges: readonly BoundRange[];
  readonly names: readonly string[];
}

/** A cell that holds a literal. */
interface LiteralCell {
  readonly kind: "literal";
  readonly id: FormulaCellId;
  readonly key: string;
  readonly input: FormulaLiteralInput;
  readonly value: FormulaValue;
}

/** A cell that holds a formula: its bound tree (or the error its text gives) and what it depends on. */
interface FormulaCell {
  readonly kind: "formula";
  readonly id: FormulaCellId;
  readonly key: string;
  readonly text: string;
  /** `null` when the text did not parse; `failure` is then its value. */
  readonly expression: BoundFormulaExpression | null;
  readonly failure: FormulaErrorValue;
  /** Whether the text named a row, column or sheet that did not exist, so the editor shows the text as typed. */
  readonly unresolved: boolean;
  /** Every reference, range and name the tree holds; none when the text did not parse. */
  readonly collected: FormulaReferences<BoundCellReference>;
  dependencies: Dependencies;
  value: FormulaValue;
}

/** A cell that holds something. */
type CellState = LiteralCell | FormulaCell;

/** A range's rectangle in current positions. */
interface Rectangle {
  readonly sheet: SheetState;
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** A position on a sheet. */
interface Position {
  readonly sheet: SheetState;
  readonly row: number;
  readonly column: number;
}

const NO_DEPENDENCIES: Dependencies = { references: [], ranges: [], names: [] };
const NOTHING_COLLECTED: FormulaReferences<BoundCellReference> = { references: [], ranges: [], names: [] };
const NO_CELLS: ReadonlySet<FormulaCell> = new Set();
const DEFAULT_PARSE_CACHE_SIZE = 2048;
/** A name: a letter or underscore, then letters, digits, underscores and dots, at most 255 characters (Excel's rules). */
const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_.]{0,254}$/u;
/** What a reference to a row, column or sheet that is gone writes and gives. */
const MISSING_A1: A1FormulaExpression = { kind: "error", code: "#REF!" };
const MISSING_BOUND: BoundFormulaExpression = { kind: "error", code: "#REF!" };

/** The map key of a cell. JSON keeps any id text apart from any other. */
export function formulaCellKey(cell: FormulaCellId): string {
  return JSON.stringify([cell.sheetId, cell.rowId, cell.columnId]);
}

/** Positions by id. */
function indexOf(ids: readonly string[]): Map<string, number> {
  return new Map(ids.map((id, position): [string, number] => [id, position]));
}

/** Whether a list of ids holds one twice. */
function hasDuplicates(ids: readonly string[]): boolean {
  return new Set(ids).size !== ids.length;
}

/** Whether a name may be defined: Excel's name rules, and nothing that reads as a cell or a logical. */
export function isValidFormulaName(name: string): boolean {
  return NAME_PATTERN.test(name) && !looksLikeA1Reference(name) && !isFormulaLogicalLiteral(name);
}

/** Adds `cell` to the set under `key`. */
function addTo(index: Map<string, Set<FormulaCell>>, key: string, cell: FormulaCell): void {
  const set = index.get(key) ?? new Set<FormulaCell>();
  set.add(cell);
  index.set(key, set);
}

/** Removes `cell` from the set under `key`, which `link` filled, and the set once it is empty. */
function removeFrom(index: Map<string, Set<FormulaCell>>, key: string, cell: FormulaCell): void {
  const set = requireMapValue(index, key, "dependency index entry");
  set.delete(cell);
  if (set.size === 0) {
    index.delete(key);
  }
}

/** Whether a position lies inside a rectangle. */
function contains(rectangle: Rectangle, position: { readonly row: number; readonly column: number }): boolean {
  return (
    position.row >= rectangle.top &&
    position.row <= rectangle.bottom &&
    position.column >= rectangle.left &&
    position.column <= rectangle.right
  );
}

/** The formula engine of one workbook. */
export class FormulaEngine {
  public readonly limits: FormulaLimits;
  /** What construction skipped (an unknown cell, an invalid name), for the caller's warnings port. */
  public readonly warnings: readonly FormulaRejection[];

  private readonly sheets = new Map<string, SheetState>();
  private readonly sheetOrder: string[] = [];
  private readonly sheetIdsByName = new Map<string, string>();
  private readonly cells = new Map<string, CellState>();
  private readonly names = new Map<string, StoredName>();
  private readonly referenceDependents = new Map<string, Set<FormulaCell>>();
  private readonly rangeDependents = new Map<string, Set<FormulaCell>>();
  private readonly nameDependents = new Map<string, Set<FormulaCell>>();
  private readonly parseCache = new Map<string, FormulaParseOutcome>();
  private readonly parseCacheSize: number;
  private readonly context: FormulaEvaluationContext<BoundCellReference>;
  private changeCount = 0;

  public constructor(options: FormulaEngineOptions = {}) {
    this.limits = resolveFormulaLimits(options.limits);
    this.parseCacheSize = options.parseCacheSize ?? DEFAULT_PARSE_CACHE_SIZE;
    this.context = {
      valueOf: (reference) => this.valueOfReference(reference),
      cellsOf: (start, end) => this.cellsOfRange({ start, end }),
      cellsOfName: (name) => this.cellsOfName(name),
      functions: options.functions ?? DEFAULT_FORMULA_FUNCTIONS,
      limits: this.limits,
    };
    const warnings: FormulaRejection[] = [];
    const setUp = (command: FormulaCommand): void => {
      const result = this.execute(command);
      if (result.ok) {
        return;
      }
      if (result.rejection.code === "duplicate-id") {
        throw new FormulaEngineConfigurationError(result.rejection.message);
      }
      warnings.push(result.rejection);
    };
    for (const sheet of options.sheets ?? []) {
      setUp({ kind: "add-sheet", sheet });
    }
    for (const definition of options.names ?? []) {
      setUp({ kind: "define-name", definition });
    }
    const edits = (options.cells ?? []).filter((edit) => {
      const problem = this.problemWithCell(edit.cell);
      if (problem !== null) {
        warnings.push(problem);
      }
      return problem === null;
    });
    setUp({ kind: "set-cell-inputs", edits });
    this.warnings = warnings;
    this.changeCount = 0;
  }

  // ── Queries ──────────────────────────────────────────────────────────────

  /** Counts successful commands, so a view can tell that something changed. */
  public get version(): number {
    return this.changeCount;
  }

  /** The sheets, in order. */
  public sheetList(): FormulaSheetDefinition[] {
    return this.sheetOrder.map((id) => {
      const sheet = requireMapValue(this.sheets, id, "sheet");
      return { id, name: sheet.name, rowIds: sheet.rowIds, columnIds: sheet.columnIds };
    });
  }

  /** The named ranges, their references written in the current order with sheet and pins. */
  public nameList(): FormulaNameDefinition[] {
    return [...this.names.values()].map((name) => ({ name: name.name, sheetId: name.sheetId, reference: this.writeRange(name) }));
  }

  /** The value a cell shows: its formula's result, or its literal value; empty for a cell that holds nothing. */
  public valueOf(cell: FormulaCellId): FormulaValue {
    return this.cells.get(formulaCellKey(cell))?.value ?? EMPTY_FORMULA_VALUE;
  }

  /** The value a cell shows, as plain text. */
  public displayTextOf(cell: FormulaCellId): string {
    return formatFormulaValue(this.valueOf(cell));
  }

  /**
   * A cell's input, as it would be typed now: a formula's references are written in the current A1 order, so the
   * input binds to the same cells when it is set again (by undo, or after saving). Text that did not parse, or that
   * named a cell that did not exist, stays as typed.
   */
  public inputOf(cell: FormulaCellId): FormulaCellInput {
    const state = this.cells.get(formulaCellKey(cell));
    if (state === undefined) {
      return EMPTY_FORMULA_CELL_INPUT;
    }
    return state.kind === "literal" ? state.input : { kind: "formula", text: this.editTextOf(cell) };
  }

  /** The text the cell editor shows: a formula with its references in the current A1 order; a literal, quoted if needed. */
  public editTextOf(cell: FormulaCellId): string {
    const state = this.cells.get(formulaCellKey(cell));
    if (state === undefined) {
      return "";
    }
    if (state.kind === "literal") {
      return formulaEditorTextOf(state.input);
    }
    return state.expression === null || state.unresolved ? state.text : this.writeFormula(state.expression);
  }

  /** A cell's A1 address in the current order (`B2`, or `Sheet2!B2` with its sheet); `null` when it is not laid out. */
  public addressOf(cell: FormulaCellId, withSheet = false): string | null {
    const reference = this.toA1({ ...cell, qualified: withSheet, absoluteRow: false, absoluteColumn: false });
    return reference === null ? null : writeA1Reference(reference, withSheet);
  }

  /** The cell an A1 address names, read on `sheetId` (`B2`, `Sheet2!B2`); `null` when it names no cell. */
  public cellAt(sheetId: string, address: string): FormulaCellId | null {
    const parsed = this.parse(`=${address}`);
    if (!parsed.ok || parsed.expression.kind !== "reference") {
      return null;
    }
    const bound = this.bindReference(parsed.expression.reference, sheetId);
    return bound === null ? null : { sheetId: bound.sheetId, rowId: bound.rowId, columnId: bound.columnId };
  }

  /**
   * The input a copy or fill of `source` writes into `target`: a formula moved by the distance between them in the
   * current order (relative references shift, pinned ones stay, off-grid ones become `#REF!`); a literal as it is.
   * `null` when either cell is not laid out.
   */
  public copiedInput(source: FormulaCellId, target: FormulaCellId): FormulaCellInput | null {
    const from = this.positionOf(source);
    const to = this.positionOf(target);
    if (from === null || to === null) {
      return null;
    }
    const input = this.inputOf(source);
    if (input.kind !== "formula") {
      return input;
    }
    const offset = { rows: to.row - from.row, columns: to.column - from.column };
    return { kind: "formula", text: offsetFormulaText(this.editTextOf(source), offset, this.limits) };
  }

  // ── Commands ─────────────────────────────────────────────────────────────

  /** Handles one command atomically: it applies in full and says what changed and how to undo it, or changes nothing. */
  public execute(command: FormulaCommand): FormulaCommandResult {
    const result = this.handle(command);
    if (result.ok) {
      this.changeCount += 1;
    }
    return result;
  }

  private handle(command: FormulaCommand): FormulaCommandResult {
    switch (command.kind) {
      case "set-cell-inputs":
        return this.setFormulaCellInputs(command.edits);
      case "set-row-order":
        return this.setOrder(command.sheetId, command.rowIds, "row");
      case "set-column-order":
        return this.setOrder(command.sheetId, command.columnIds, "column");
      case "add-sheet":
        return this.addSheet(command.sheet, command.index);
      case "rename-sheet":
        return this.renameSheet(command.sheetId, command.name);
      case "remove-sheet":
        return this.removeSheet(command.sheetId);
      case "define-name":
        return this.defineName(command.definition);
      case "remove-name":
        return this.removeName(command.name);
    }
  }

  private setFormulaCellInputs(edits: readonly FormulaCellEdit[]): FormulaCommandResult {
    for (const edit of edits) {
      const problem = this.problemWithCell(edit.cell);
      if (problem !== null) {
        return { ok: false, rejection: problem };
      }
    }
    const previous = new Map<string, FormulaCellEdit>();
    for (const edit of edits) {
      const key = formulaCellKey(edit.cell);
      if (!previous.has(key)) {
        previous.set(key, { cell: edit.cell, input: this.inputOf(edit.cell) });
      }
      this.writeCell(edit.cell, key, edit.input);
    }
    const roots = [...previous].map(([key, edit]) => ({ key, id: edit.cell }));
    const changed = this.recalculate(roots);
    for (const root of roots) {
      changed.set(root.key, root.id);
    }
    return { ok: true, changedCells: [...changed.values()], undo: [{ kind: "set-cell-inputs", edits: [...previous.values()] }] };
  }

  private setOrder(sheetId: string, ids: readonly string[], axis: "row" | "column"): FormulaCommandResult {
    const sheet = this.sheets.get(sheetId);
    if (sheet === undefined) {
      return formulaRejection("unknown-sheet", `No sheet has the id "${sheetId}".`);
    }
    if (hasDuplicates(ids)) {
      return formulaRejection("duplicate-id", `The new ${axis} order of sheet "${sheetId}" holds an id twice.`);
    }
    const kept = new Set(ids);
    let restore: FormulaCommand;
    let removed: FormulaCellEdit[];
    if (axis === "row") {
      restore = { kind: "set-row-order", sheetId, rowIds: sheet.rowIds };
      removed = this.removeCells((cell) => cell.sheetId === sheetId && !kept.has(cell.rowId));
      sheet.rowIds = [...ids];
      sheet.rowIndex = indexOf(ids);
    } else {
      restore = { kind: "set-column-order", sheetId, columnIds: sheet.columnIds };
      removed = this.removeCells((cell) => cell.sheetId === sheetId && !kept.has(cell.columnId));
      sheet.columnIds = [...ids];
      sheet.columnIndex = indexOf(ids);
    }
    return this.afterLayoutChange(removed, restore);
  }

  private addSheet(sheet: FormulaSheetDefinition, index: number | undefined): FormulaCommandResult {
    if (this.sheets.has(sheet.id)) {
      return formulaRejection("duplicate-id", `A sheet already has the id "${sheet.id}".`);
    }
    if (hasDuplicates(sheet.rowIds) || hasDuplicates(sheet.columnIds)) {
      return formulaRejection("duplicate-id", `The rows or columns of sheet "${sheet.id}" hold an id twice.`);
    }
    const nameProblem = this.problemWithSheetName(sheet.name, null);
    if (nameProblem !== null) {
      return { ok: false, rejection: nameProblem };
    }
    this.sheets.set(sheet.id, {
      id: sheet.id,
      name: sheet.name,
      rowIds: [...sheet.rowIds],
      columnIds: [...sheet.columnIds],
      rowIndex: indexOf(sheet.rowIds),
      columnIndex: indexOf(sheet.columnIds),
    });
    this.sheetOrder.splice(index ?? this.sheetOrder.length, 0, sheet.id);
    this.sheetIdsByName.set(sheet.name.toUpperCase(), sheet.id);
    return this.afterLayoutChange([], { kind: "remove-sheet", sheetId: sheet.id });
  }

  private renameSheet(sheetId: string, name: string): FormulaCommandResult {
    const sheet = this.sheets.get(sheetId);
    if (sheet === undefined) {
      return formulaRejection("unknown-sheet", `No sheet has the id "${sheetId}".`);
    }
    const nameProblem = this.problemWithSheetName(name, sheetId);
    if (nameProblem !== null) {
      return { ok: false, rejection: nameProblem };
    }
    const previousName = sheet.name;
    this.sheetIdsByName.delete(previousName.toUpperCase());
    this.sheetIdsByName.set(name.toUpperCase(), sheetId);
    sheet.name = name;
    // Formulas are bound by id, so no value changes; only the text the editor shows does.
    return { ok: true, changedCells: [], undo: [{ kind: "rename-sheet", sheetId, name: previousName }] };
  }

  private removeSheet(sheetId: string): FormulaCommandResult {
    const sheet = this.sheets.get(sheetId);
    if (sheet === undefined) {
      return formulaRejection("unknown-sheet", `No sheet has the id "${sheetId}".`);
    }
    const index = this.sheetOrder.indexOf(sheetId);
    const definition: FormulaSheetDefinition = {
      id: sheetId,
      name: sheet.name,
      rowIds: sheet.rowIds,
      columnIds: sheet.columnIds,
    };
    const removed = this.removeCells((cell) => cell.sheetId === sheetId);
    this.sheets.delete(sheetId);
    this.sheetOrder.splice(index, 1);
    this.sheetIdsByName.delete(sheet.name.toUpperCase());
    return this.afterLayoutChange(removed, { kind: "add-sheet", sheet: definition, index });
  }

  private defineName(definition: FormulaNameDefinition): FormulaCommandResult {
    if (!isValidFormulaName(definition.name)) {
      return formulaRejection("invalid-name", `"${definition.name}" is not a name a formula can use.`);
    }
    if (!this.sheets.has(definition.sheetId)) {
      return formulaRejection("unknown-sheet", `No sheet has the id "${definition.sheetId}".`);
    }
    const parsed = this.parse(`=${definition.reference}`);
    const target = parsed.ok ? this.bindTarget(parsed.expression, definition.sheetId) : null;
    if (target === null) {
      return formulaRejection("invalid-reference", `"${definition.reference}" is not a cell or range of an existing sheet.`);
    }
    const key = definition.name.toUpperCase();
    const previous = this.names.get(key);
    const undo: FormulaCommand =
      previous === undefined ? { kind: "remove-name", name: definition.name } : this.redefinition(previous);
    this.names.set(key, { name: definition.name, sheetId: definition.sheetId, ...target });
    return this.afterNameChange(key, undo);
  }

  private removeName(name: string): FormulaCommandResult {
    const key = name.toUpperCase();
    const previous = this.names.get(key);
    if (previous === undefined) {
      return formulaRejection("unknown-name", `No range is named "${name}".`);
    }
    this.names.delete(key);
    return this.afterNameChange(key, this.redefinition(previous));
  }

  // ── Command helpers ──────────────────────────────────────────────────────

  /** The command that defines a stored name again as it stands. */
  private redefinition(name: StoredName): FormulaCommand {
    return { kind: "define-name", definition: { name: name.name, sheetId: name.sheetId, reference: this.writeRange(name) } };
  }

  /** Why a cell cannot be written: its sheet, row or column is not laid out; `null` when it can. */
  private problemWithCell(cell: FormulaCellId): FormulaRejection | null {
    const sheet = this.sheets.get(cell.sheetId);
    if (sheet === undefined) {
      return { code: "unknown-sheet", message: `No sheet has the id "${cell.sheetId}".` };
    }
    if (!sheet.rowIndex.has(cell.rowId)) {
      return { code: "unknown-row", message: `Sheet "${cell.sheetId}" has no row "${cell.rowId}".` };
    }
    return sheet.columnIndex.has(cell.columnId)
      ? null
      : { code: "unknown-column", message: `Sheet "${cell.sheetId}" has no column "${cell.columnId}".` };
  }

  /** Why a sheet name is refused (invalid, or another sheet's name in any case); `null` when it is fine. */
  private problemWithSheetName(name: string, ownId: string | null): FormulaRejection | null {
    if (!isValidFormulaSheetName(name)) {
      return { code: "invalid-sheet-name", message: `"${name}" is not a valid sheet name.` };
    }
    const holder = this.sheetIdsByName.get(name.toUpperCase());
    return holder === undefined || holder === ownId
      ? null
      : { code: "duplicate-sheet-name", message: `Another sheet is already named "${name}".` };
  }

  /** Removes the cells `matches` picks, and returns the edits that put them back. */
  private removeCells(matches: (cell: FormulaCellId) => boolean): FormulaCellEdit[] {
    const removed: FormulaCellEdit[] = [];
    // Deleting the entry being visited is safe: a Map iterator moves on past it.
    for (const state of this.cells.values()) {
      if (matches(state.id)) {
        removed.push({ cell: state.id, input: this.inputOf(state.id) });
        this.forget(state);
      }
    }
    return removed;
  }

  /** After rows, columns or sheets change: every formula is worked out again, since ranges now cover other cells. */
  private afterLayoutChange(removed: readonly FormulaCellEdit[], restore: FormulaCommand): FormulaCommandResult {
    this.rebindUnresolved();
    const changed = this.recalculate(this.allFormulaCells());
    for (const edit of removed) {
      changed.set(formulaCellKey(edit.cell), edit.cell);
    }
    const undo: FormulaCommand[] = removed.length === 0 ? [restore] : [restore, { kind: "set-cell-inputs", edits: removed }];
    return { ok: true, changedCells: [...changed.values()], undo };
  }

  /**
   * Binds each formula whose text named a cell or a sheet that was not there again, at the layout as it is now: rows
   * that arrive after the formula (a sheet read from a server fills in after the sheets that refer to it) are found.
   * A formula that was bound keeps its cells, as a sort needs.
   */
  private rebindUnresolved(): void {
    for (const state of this.allFormulaCells()) {
      if (!state.unresolved) continue;
      this.unlink(state);
      const rebound = this.formulaCell(state.id, state.key, state.text);
      this.cells.set(state.key, rebound);
      this.link(rebound);
    }
  }

  /** After a name is defined or removed: the formulas that use it are re-linked and worked out again. */
  private afterNameChange(key: string, undo: FormulaCommand): FormulaCommandResult {
    const users = [...(this.nameDependents.get(key) ?? NO_CELLS)];
    for (const user of users) {
      this.unlink(user);
      user.dependencies = this.dependenciesOf(user.collected);
      this.link(user);
    }
    const changed = this.recalculate(users);
    return { ok: true, changedCells: [...changed.values()], undo: [undo] };
  }

  // ── Cells, binding and the dependency graph ──────────────────────────────

  /** Writes one cell's input; a formula is parsed (through the cache) and bound to the cell's sheet. */
  private writeCell(cell: FormulaCellId, key: string, input: FormulaCellInput): void {
    const existing = this.cells.get(key);
    if (existing !== undefined) {
      this.forget(existing);
    }
    if (input.kind === "empty") {
      return;
    }
    if (input.kind !== "formula") {
      this.cells.set(key, { kind: "literal", id: cell, key, input, value: formulaLiteralValue(input) });
      return;
    }
    const state = this.formulaCell(cell, key, input.text);
    this.cells.set(key, state);
    this.link(state);
  }

  /** Removes a cell and its place in the dependency indexes. */
  private forget(state: CellState): void {
    if (state.kind === "formula") {
      this.unlink(state);
    }
    this.cells.delete(state.key);
  }

  /** A formula cell for text typed on the cell's sheet: parsed, bound to ids, and not yet worked out. */
  private formulaCell(cell: FormulaCellId, key: string, text: string): FormulaCell {
    const parsed = this.parse(text);
    const base = { kind: "formula", id: cell, key, text, value: EMPTY_FORMULA_VALUE } satisfies Partial<FormulaCell>;
    if (!parsed.ok) {
      const failure = formulaError("#ERROR!", parsed.reason);
      return {
        ...base,
        expression: null,
        failure,
        unresolved: false,
        collected: NOTHING_COLLECTED,
        dependencies: NO_DEPENDENCIES,
      };
    }
    let unresolved = false;
    const expression = mapFormulaReferences<A1Reference, BoundCellReference>(
      parsed.expression,
      (reference) => {
        const bound = this.bindReference(reference, cell.sheetId);
        if (bound === null) {
          unresolved = true;
          return MISSING_BOUND;
        }
        return { kind: "reference", reference: bound };
      },
      (start, end) => {
        const range = this.bindRange(start, end, cell.sheetId);
        if (range === null) {
          unresolved = true;
          return MISSING_BOUND;
        }
        return { kind: "range", start: range.start, end: range.end };
      },
    );
    const failure = formulaError("#ERROR!", "syntax");
    const collected = collectFormulaReferences(expression);
    return { ...base, expression, failure, unresolved, collected, dependencies: this.dependenciesOf(collected) };
  }

  /** Parses formula text, keeping recent results so a text met again is not parsed again. */
  private parse(text: string): FormulaParseOutcome {
    const cached = this.parseCache.get(text);
    if (cached !== undefined) {
      return cached;
    }
    const outcome = parseFormula(text, this.limits);
    if (this.parseCache.size >= this.parseCacheSize) {
      // A Map iterates in insertion order, so the first key is the oldest.
      for (const oldest of this.parseCache.keys()) {
        this.parseCache.delete(oldest);
        break;
      }
    }
    this.parseCache.set(text, outcome);
    return outcome;
  }

  /** The sheet an A1 reference names: the formula's own when unqualified, else by name in any case. */
  private sheetOf(reference: A1Reference, ownSheetId: string): SheetState | undefined {
    const id = reference.sheet === null ? ownSheetId : this.sheetIdsByName.get(reference.sheet.toUpperCase());
    return id === undefined ? undefined : this.sheets.get(id);
  }

  /** An A1 reference bound to the row and column now at its position; `null` when there is none. */
  private bindReference(reference: A1Reference, ownSheetId: string): BoundCellReference | null {
    const sheet = this.sheetOf(reference, ownSheetId);
    const rowId = sheet?.rowIds.at(reference.row);
    const columnId = sheet?.columnIds.at(reference.column);
    if (sheet === undefined || rowId === undefined || columnId === undefined) {
      return null;
    }
    return {
      sheetId: sheet.id,
      qualified: reference.sheet !== null,
      rowId,
      columnId,
      absoluteRow: reference.absoluteRow,
      absoluteColumn: reference.absoluteColumn,
    };
  }

  /** Both corners of a range bound; `null` when either has no cell. */
  private bindRange(start: A1Reference, end: A1Reference, ownSheetId: string): BoundRange | null {
    const boundStart = this.bindReference(start, ownSheetId);
    const boundEnd = this.bindReference(end, ownSheetId);
    return boundStart === null || boundEnd === null ? null : { start: boundStart, end: boundEnd };
  }

  /** A named range's target: one cell (both corners the same) or a range; `null` for anything else. */
  private bindTarget(expression: A1FormulaExpression, sheetId: string): BoundRange | null {
    if (expression.kind === "range") {
      return this.bindRange(expression.start, expression.end, sheetId);
    }
    return expression.kind === "reference" ? this.bindRange(expression.reference, expression.reference, sheetId) : null;
  }

  /** What a formula depends on now, from what its tree holds and its names' current targets. */
  private dependenciesOf(found: FormulaReferences<BoundCellReference>): Dependencies {
    const names = found.names.map((name) => name.toUpperCase());
    const nameRanges = names.flatMap((name) => {
      const target = this.names.get(name);
      return target === undefined ? [] : [{ start: target.start, end: target.end }];
    });
    return { references: found.references.map(formulaCellKey), ranges: [...found.ranges, ...nameRanges], names };
  }

  /** Adds a formula cell to the dependency indexes. */
  private link(state: FormulaCell): void {
    for (const reference of new Set(state.dependencies.references)) {
      addTo(this.referenceDependents, reference, state);
    }
    for (const sheetId of new Set(state.dependencies.ranges.map((range) => range.start.sheetId))) {
      addTo(this.rangeDependents, sheetId, state);
    }
    for (const name of new Set(state.dependencies.names)) {
      addTo(this.nameDependents, name, state);
    }
  }

  /** Removes a formula cell from the dependency indexes. */
  private unlink(state: FormulaCell): void {
    for (const reference of new Set(state.dependencies.references)) {
      removeFrom(this.referenceDependents, reference, state);
    }
    for (const sheetId of new Set(state.dependencies.ranges.map((range) => range.start.sheetId))) {
      removeFrom(this.rangeDependents, sheetId, state);
    }
    for (const name of new Set(state.dependencies.names)) {
      removeFrom(this.nameDependents, name, state);
    }
  }

  /** Every formula cell. */
  private allFormulaCells(): FormulaCell[] {
    return [...this.cells.values()].filter((state): state is FormulaCell => state.kind === "formula");
  }

  /** The formula cells that read a laid-out cell, directly or through a range. */
  private dependentsOf(key: string, cell: FormulaCellId): FormulaCell[] {
    const position = this.knownPositionOf(cell);
    const throughRanges = [...(this.rangeDependents.get(cell.sheetId) ?? NO_CELLS)].filter((formula) =>
      formula.dependencies.ranges.some((range) => {
        const rectangle = this.rectangleOf(range);
        return rectangle !== null && contains(rectangle, position);
      }),
    );
    return [...(this.referenceDependents.get(key) ?? NO_CELLS), ...throughRanges];
  }

  /**
   * Works out again the formula cells among `roots` and every formula cell that depends on them, in dependency order;
   * cells on a cycle give `#CYCLE!`. Returns the cells whose value changed, by key.
   */
  private recalculate(roots: readonly { readonly key: string; readonly id: FormulaCellId }[]): Map<string, FormulaCellId> {
    const dirty = new Map<string, FormulaCell>();
    const seen = new Set(roots.map((root) => root.key));
    const pending = [...roots];
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      const state = this.cells.get(next.key);
      if (state?.kind === "formula") {
        dirty.set(next.key, state);
      }
      for (const dependent of this.dependentsOf(next.key, next.id)) {
        if (!seen.has(dependent.key)) {
          seen.add(dependent.key);
          pending.push(dependent);
        }
      }
    }
    const dirtyBySheet = new Map<string, FormulaCell[]>();
    for (const state of dirty.values()) {
      // Appended in place: copying the list for every cell made a long chain quadratic.
      const onSheet = dirtyBySheet.get(state.id.sheetId);
      if (onSheet === undefined) {
        dirtyBySheet.set(state.id.sheetId, [state]);
      } else {
        onSheet.push(state);
      }
    }
    const changed = new Map<string, FormulaCellId>();
    const precedentsOf = (key: string): string[] =>
      this.precedentsWithin(requireMapValue(dirty, key, "cell"), dirty, dirtyBySheet);
    for (const step of orderFormulaEvaluation(dirty.keys(), precedentsOf)) {
      const keys = step.kind === "evaluate" ? [step.node] : step.nodes;
      for (const key of keys) {
        const state = requireMapValue(dirty, key, "cell");
        const value = step.kind === "evaluate" ? this.evaluate(state) : formulaError("#CYCLE!", "cycle");
        if (!sameFormulaValue(value, state.value)) {
          changed.set(key, state.id);
        }
        state.value = value;
      }
    }
    return changed;
  }

  /** A formula cell's result. */
  private evaluate(state: FormulaCell): FormulaValue {
    return state.expression === null ? state.failure : evaluateFormula(state.expression, this.context);
  }

  /** The dirty formula cells a formula reads, directly or through a range. */
  private precedentsWithin(
    state: FormulaCell,
    dirty: ReadonlyMap<string, FormulaCell>,
    dirtyBySheet: ReadonlyMap<string, readonly FormulaCell[]>,
  ): string[] {
    const found = state.dependencies.references.filter((reference) => dirty.has(reference));
    for (const range of state.dependencies.ranges) {
      const rectangle = this.rectangleOf(range);
      if (rectangle !== null) {
        found.push(...this.dirtyInside(rectangle, dirty, dirtyBySheet.get(rectangle.sheet.id) ?? []));
      }
    }
    return found;
  }

  /** The dirty formula cells inside a rectangle, by walking whichever is smaller: the rectangle or the dirty cells. */
  private dirtyInside(
    rectangle: Rectangle,
    dirty: ReadonlyMap<string, FormulaCell>,
    candidates: readonly FormulaCell[],
  ): string[] {
    const area = (rectangle.bottom - rectangle.top + 1) * (rectangle.right - rectangle.left + 1);
    if (area > this.limits.maxRangeCells) {
      // The formula gives #NUM! without reading the range, so it depends on none of it.
      return [];
    }
    if (area > candidates.length) {
      return candidates.filter((candidate) => contains(rectangle, this.knownPositionOf(candidate.id))).map((cell) => cell.key);
    }
    return this.keysInside(rectangle).filter((key) => dirty.has(key));
  }

  /** Every cell key of a rectangle, row by row. */
  private keysInside(rectangle: Rectangle): string[] {
    const rows = rectangle.sheet.rowIds.slice(rectangle.top, rectangle.bottom + 1);
    const columns = rectangle.sheet.columnIds.slice(rectangle.left, rectangle.right + 1);
    return rows.flatMap((rowId) => columns.map((columnId) => formulaCellKey({ sheetId: rectangle.sheet.id, rowId, columnId })));
  }

  // ── Positions, and reading cells for the evaluator ───────────────────────

  /** A cell's current position; `null` when its sheet, row or column is gone. */
  private positionOf(cell: FormulaCellId): Position | null {
    const sheet = this.sheets.get(cell.sheetId);
    const row = sheet?.rowIndex.get(cell.rowId);
    const column = sheet?.columnIndex.get(cell.columnId);
    return sheet === undefined || row === undefined || column === undefined ? null : { sheet, row, column };
  }

  /** The position of a cell known to be laid out (an edited or stored cell); a missing one is a broken invariant. */
  private knownPositionOf(cell: FormulaCellId): Position {
    const sheet = requireMapValue(this.sheets, cell.sheetId, "sheet");
    return {
      sheet,
      row: requireMapValue(sheet.rowIndex, cell.rowId, "row"),
      column: requireMapValue(sheet.columnIndex, cell.columnId, "column"),
    };
  }

  /** A bound range's rectangle in the current order; `null` when a corner is gone. */
  private rectangleOf(range: BoundRange): Rectangle | null {
    const start = this.positionOf(range.start);
    const end = this.positionOf(range.end);
    if (start === null || end === null) {
      return null;
    }
    return {
      sheet: start.sheet,
      top: Math.min(start.row, end.row),
      bottom: Math.max(start.row, end.row),
      left: Math.min(start.column, end.column),
      right: Math.max(start.column, end.column),
    };
  }

  /** The value a bound reference reads; `#REF!` once its sheet, row or column is gone. */
  private valueOfReference(reference: BoundCellReference): FormulaValue {
    return this.positionOf(reference) === null ? formulaError("#REF!", "missing-reference") : this.valueOf(reference);
  }

  /** A bound range's cells, row by row; `#REF!` once a corner is gone, `#NUM!` past the range limit. */
  private cellsOfRange(range: BoundRange): FormulaCellsOutcome {
    const rectangle = this.rectangleOf(range);
    if (rectangle === null) {
      return formulaError("#REF!", "missing-reference");
    }
    const rows = rectangle.bottom - rectangle.top + 1;
    const columns = rectangle.right - rectangle.left + 1;
    if (rows * columns > this.limits.maxRangeCells) {
      return formulaError("#NUM!", "range-too-large");
    }
    const values = this.keysInside(rectangle).map((key) => this.cells.get(key)?.value ?? EMPTY_FORMULA_VALUE);
    return { kind: "cells", rows, columns, values };
  }

  /** A named range's cells; `#NAME?` while it is not defined. */
  private cellsOfName(name: string): FormulaCellsOutcome {
    const target = this.names.get(name.toUpperCase());
    return target === undefined ? formulaError("#NAME?", "unknown-name") : this.cellsOfRange(target);
  }

  // ── Writing bound formulas back as A1 ────────────────────────────────────

  /** A bound reference at its current A1 position; `null` when its sheet, row or column is gone. */
  private toA1(reference: BoundCellReference): A1Reference | null {
    const position = this.positionOf(reference);
    if (position === null) {
      return null;
    }
    return {
      sheet: reference.qualified ? position.sheet.name : null,
      column: position.column,
      row: position.row,
      absoluteColumn: reference.absoluteColumn,
      absoluteRow: reference.absoluteRow,
    };
  }

  /** A bound formula written in the current A1 order; a reference whose row, column or sheet is gone writes `#REF!`. */
  private writeFormula(expression: BoundFormulaExpression): string {
    const a1 = mapFormulaReferences<BoundCellReference, A1Reference>(
      expression,
      (reference) => {
        const written = this.toA1(reference);
        return written === null ? MISSING_A1 : { kind: "reference", reference: written };
      },
      (start, end) => {
        const writtenStart = this.toA1(start);
        const writtenEnd = this.toA1(end);
        return writtenStart === null || writtenEnd === null
          ? MISSING_A1
          : { kind: "range", start: writtenStart, end: writtenEnd };
      },
    );
    return printA1Formula(a1);
  }

  /** A named range's target written with its sheet and pins, as `define-name` reads it; `#REF!` once it is gone. */
  private writeRange(range: BoundRange): string {
    const start = this.toA1({ ...range.start, qualified: true });
    const end = this.toA1({ ...range.end, qualified: true });
    if (start === null || end === null) {
      return "#REF!";
    }
    const single = start.row === end.row && start.column === end.column;
    return single ? writeA1Reference(start, true) : `${writeA1Reference(start, true)}:${writeA1Reference(end, false)}`;
  }
}

/** Builds a formula engine. Throws `FormulaEngineConfigurationError` for duplicate sheet, row or column ids. */
export function createFormulaEngine(options: FormulaEngineOptions = {}): FormulaEngine {
  return new FormulaEngine(options);
}
