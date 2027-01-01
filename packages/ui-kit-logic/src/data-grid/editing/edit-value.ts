// What a DataTable cell edit writes (spec §5.7 "Editing", #51 round 2): a value of one of the kinds the table's editors
// make. Text, a finite number (a count, minor units of money, a percentage, an instant in epoch milliseconds), a
// boolean, `null` for an empty cell, or a list of choices for a multi-select column. Bounded (spec §10), so a value a
// port echoes back or a custom editor hands over cannot grow without limit.

import { z } from "zod";

import type { GridEditCell } from "../transactions/edit-session";
import { GRID_MAX_CELL_TEXT_LENGTH } from "../transactions/record-model";

/** The most choices one multi-select value holds. */
export const GRID_MAX_EDIT_CHOICES = 500;

/** The longest id the edit commands accept. */
export const GRID_MAX_EDIT_ID_LENGTH = 512;

/** A value one edit writes into one cell. */
export type GridEditValue = string | number | boolean | null | readonly string[];

/** The schema of an edit value: a number must be finite, text and lists are bounded. */
export const GridEditValueSchema: z.ZodType<GridEditValue> = z.union([
  z.string().max(GRID_MAX_CELL_TEXT_LENGTH),
  z.number().finite(),
  z.boolean(),
  z.null(),
  z.array(z.string().max(GRID_MAX_CELL_TEXT_LENGTH)).max(GRID_MAX_EDIT_CHOICES).readonly(),
]);

/** The cell an edit is on, by the row's and the column's ids: the Spreadsheet's edit cell. */
export type { GridEditCell } from "../transactions/edit-session";

const EditIdSchema = z.string().min(1).max(GRID_MAX_EDIT_ID_LENGTH);

/** The schema of an edit's cell. */
export const GridEditCellSchema: z.ZodType<GridEditCell> = z.object({ rowId: EditIdSchema, columnId: EditIdSchema });

const ChoiceListSchema = z.array(z.string()).readonly();

/** The value as a list of choices, or `null` when it is not a list. */
function choicesOf(value: GridEditValue): readonly string[] | null {
  const parsed = ChoiceListSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Whether two edit values are the same: lists by their choices in order, the rest by identity (`NaN` never occurs). */
export function areGridEditValuesEqual(left: GridEditValue, right: GridEditValue): boolean {
  const leftChoices = choicesOf(left);
  const rightChoices = choicesOf(right);
  if (leftChoices === null || rightChoices === null) return left === right;
  return (
    leftChoices.length === rightChoices.length &&
    leftChoices.every((choice: string, index: number): boolean => rightChoices.at(index) === choice)
  );
}

/** A cell's key in maps of cells: unambiguous for any ids, because it is the JSON of the pair. */
export function gridEditCellKey(cell: GridEditCell): string {
  return JSON.stringify([cell.rowId, cell.columnId]);
}

/** Whether two cells are the same cell. */
export function isSameGridEditCell(left: GridEditCell, right: GridEditCell): boolean {
  return left.rowId === right.rowId && left.columnId === right.columnId;
}

/** A list whose entries that are not text read as `null`, to be left out. */
const LooseChoiceListSchema = z
  .array(z.string().max(GRID_MAX_CELL_TEXT_LENGTH).nullable().catch(null))
  .max(GRID_MAX_EDIT_CHOICES);

/**
 * What a cell's raw value (as the row holds it) is as an edit value, or `null` when it holds none an editor can
 * start from: `undefined`, a non-finite number, a bigint, an object. A list keeps only its text entries.
 */
export function toGridEditValue<TValue>(raw: TValue): GridEditValue {
  const parsed = GridEditValueSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const list = LooseChoiceListSchema.safeParse(raw);
  if (!list.success) return null;
  return list.data.flatMap((entry: string | null): readonly string[] => (entry === null ? [] : [entry]));
}
