// A spreadsheet scenario's workbook: sheets of row and column ids, the cells' inputs (numbers, text and formulas, as
// `FormulaCellInput`), named ranges, and checks (cells whose worked-out value the sample states, so a test and a demo
// can tell the engine got it right). It is exactly what `createFormulaEngine` takes. A sheet is written through
// `SampleSheet`, which turns row and column ids into A1 addresses, so a formula never names a cell by a guessed letter.
//
// A row holds money as whole sen (answer 42), but a workbook holds it as ringgit, the way a spreadsheet user types
// it and the way the Spreadsheet's currency format reads it (12.5 is RM 12.50). `money` and `moneyCheck` take sen and
// write ringgit, so a sample builds its rows and its workbook from the same amounts.

import {
  formatA1Position,
  type FormulaCellEdit,
  type FormulaCellInput,
  type FormulaNameDefinition,
  type FormulaSheetDefinition,
} from "@repo/ui-kit-logic";

import { SEN_PER_RINGGIT } from "./sample-values";

/** A cell whose value the sample states: the sheet, the cell's ids, what it is, and the value it must work out to. */
export interface SampleWorkbookCheck {
  readonly sheetId: string;
  readonly rowId: string;
  readonly columnId: string;
  readonly label: string;
  readonly expected: number;
}

/** A workbook: what `createFormulaEngine` takes, and the checks. */
export interface SampleWorkbook {
  readonly sheets: readonly FormulaSheetDefinition[];
  readonly cells: readonly FormulaCellEdit[];
  readonly names: readonly FormulaNameDefinition[];
  readonly checks: readonly SampleWorkbookCheck[];
}

/** Thrown when a sample names a row or column its sheet does not have: a bug in the sample, found at import. */
export class SampleSheetError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "SampleSheetError";
  }
}

/** Positions by id, in a `Map` so that no id can reach an object's prototype. */
function positions(ids: readonly string[]): ReadonlyMap<string, number> {
  return new Map(ids.map((id, position): [string, number] => [id, position]));
}

/** One sheet being written. */
export class SampleSheet {
  public readonly id: string;
  public readonly name: string;
  public readonly rowIds: readonly string[];
  public readonly columnIds: readonly string[];
  private readonly rowPositions: ReadonlyMap<string, number>;
  private readonly columnPositions: ReadonlyMap<string, number>;
  private readonly inputs = new Map<string, FormulaCellEdit>();
  private readonly stated: SampleWorkbookCheck[] = [];

  /** A sheet with these rows and columns, in display order. */
  public constructor(id: string, name: string, rowIds: readonly string[], columnIds: readonly string[]) {
    this.id = id;
    this.name = name;
    this.rowIds = [...rowIds];
    this.columnIds = [...columnIds];
    this.rowPositions = positions(rowIds);
    this.columnPositions = positions(columnIds);
  }

  /** The A1 address of a cell (`C4`), with `$` pins when asked. Throws for an id the sheet does not have. */
  public address(rowId: string, columnId: string, pin: "none" | "row" | "column" | "both" = "none"): string {
    const row = this.rowPositions.get(rowId);
    const column = this.columnPositions.get(columnId);
    if (row === undefined || column === undefined) {
      throw new SampleSheetError(`Sheet ${this.id} has no cell at row "${rowId}", column "${columnId}".`);
    }
    return formatA1Position(column, row, pin === "column" || pin === "both", pin === "row" || pin === "both");
  }

  /** The A1 range from one cell to another (`B2:B9`). */
  public range(fromRowId: string, fromColumnId: string, toRowId: string, toColumnId: string): string {
    return `${this.address(fromRowId, fromColumnId)}:${this.address(toRowId, toColumnId)}`;
  }

  /** Sets a cell's input; a later input for the same cell wins. */
  public set(rowId: string, columnId: string, input: FormulaCellInput): this {
    // Checks the ids.
    this.address(rowId, columnId);
    this.inputs.set(JSON.stringify([rowId, columnId]), { cell: { sheetId: this.id, rowId, columnId }, input });
    return this;
  }

  /** Sets a number. */
  public number(rowId: string, columnId: string, value: number): this {
    return this.set(rowId, columnId, { kind: "number", value });
  }

  /** Sets an amount of money, given in whole sen and written as ringgit (`12345` is 123.45). */
  public money(rowId: string, columnId: string, sen: number): this {
    return this.number(rowId, columnId, sen / SEN_PER_RINGGIT);
  }

  /** Sets text. */
  public text(rowId: string, columnId: string, value: string): this {
    return this.set(rowId, columnId, { kind: "text", value });
  }

  /** Sets a formula; `text` starts with `=`. */
  public formula(rowId: string, columnId: string, text: string): this {
    return this.set(rowId, columnId, { kind: "formula", text });
  }

  /** States the value a cell must work out to. */
  public check(rowId: string, columnId: string, label: string, expected: number): this {
    this.address(rowId, columnId);
    this.stated.push({ sheetId: this.id, rowId, columnId, label, expected });
    return this;
  }

  /** States the amount of money a cell must work out to, given in whole sen and checked as ringgit. */
  public moneyCheck(rowId: string, columnId: string, label: string, sen: number): this {
    return this.check(rowId, columnId, label, sen / SEN_PER_RINGGIT);
  }

  /** The sheet's definition. */
  public definition(): FormulaSheetDefinition {
    return { id: this.id, name: this.name, rowIds: this.rowIds, columnIds: this.columnIds };
  }

  /** Every input set, in the order first set. */
  public cells(): FormulaCellEdit[] {
    return [...this.inputs.values()];
  }

  /** Every check stated. */
  public checks(): SampleWorkbookCheck[] {
    return [...this.stated];
  }
}

/** A workbook of these sheets, in order, and these names. */
export function sampleWorkbook(sheets: readonly SampleSheet[], names: readonly FormulaNameDefinition[] = []): SampleWorkbook {
  return {
    sheets: sheets.map((sheet): FormulaSheetDefinition => sheet.definition()),
    cells: sheets.flatMap((sheet): FormulaCellEdit[] => sheet.cells()),
    names: [...names],
    checks: sheets.flatMap((sheet): SampleWorkbookCheck[] => sheet.checks()),
  };
}
