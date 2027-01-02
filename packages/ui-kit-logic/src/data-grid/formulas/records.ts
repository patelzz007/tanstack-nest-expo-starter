// Typed records as a sheet (answer 31): each record is a row keyed by its id, and each column reads one field. A text
// field is a formula only in a column marked as holding formulas, so data from a record or an import is never
// evaluated by accident.

import { z } from "zod";

import type { FormulaCellEdit, FormulaSheetDefinition } from "./commands";
import type { FormulaCellInput } from "./input";

/** A field's value as a record holds it. */
export type FormulaRecordValue = number | string | boolean | null | undefined;

/** One column of a record sheet: its id, how it reads a record's field, and whether its text may be a formula. */
export interface FormulaRecordColumn<TRecord> {
  readonly id: string;
  readonly read: (record: TRecord) => FormulaRecordValue;
  /** Whether text that starts with `=` in this column is a formula. Off by default: text stays text. */
  readonly formulas?: boolean;
}

/** What a record sheet is: the sheet, and the inputs of its cells. */
export interface FormulaRecordSheet {
  readonly sheet: FormulaSheetDefinition;
  readonly cells: readonly FormulaCellEdit[];
}

/** One field's value as a cell input. */
function inputOf(value: FormulaRecordValue, formulas: boolean): FormulaCellInput {
  if (value === null || value === undefined) {
    return { kind: "empty" };
  }
  if (value === true || value === false) {
    return { kind: "boolean", value };
  }
  const text = z.string().safeParse(value);
  if (text.success) {
    return formulas && text.data.startsWith("=") ? { kind: "formula", text: text.data } : { kind: "text", value: text.data };
  }
  return { kind: "number", value: Number(value) };
}

/**
 * A sheet of typed records: one row per record (by `rowIdOf`, in the records' order) and one column per entry of
 * `columns`, with every field as a cell input. Hand the result to `createFormulaEngine` or the `add-sheet` and
 * `set-cell-inputs` commands; duplicate row ids are refused there.
 */
export function formulaSheetFromRecords<TRecord>(
  sheet: { readonly id: string; readonly name: string },
  records: readonly TRecord[],
  rowIdOf: (record: TRecord) => string,
  columns: readonly FormulaRecordColumn<TRecord>[],
): FormulaRecordSheet {
  const rowIds = records.map(rowIdOf);
  const cells = records.flatMap((record) => {
    const rowId = rowIdOf(record);
    return columns.map((column): FormulaCellEdit => ({
      cell: { sheetId: sheet.id, rowId, columnId: column.id },
      input: inputOf(column.read(record), column.formulas === true),
    }));
  });
  return { sheet: { id: sheet.id, name: sheet.name, rowIds, columnIds: columns.map((column) => column.id) }, cells };
}
