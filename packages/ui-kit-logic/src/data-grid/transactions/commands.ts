// The write side of the grid (CQRS): the commands a person's edits become, as typed, serialisable data. A command
// names what to change; a handler (`command-handlers.ts`) applies it to the record model and returns its inverse.
// Commands never carry the read model, and they are bounded (spec §10), so a pasted or persisted command cannot grow
// without limit.

import { z } from "zod";

import type { GridCellBlock } from "../selection/cell-selection";
import type { GridBulkConfirmation, GridBulkTarget } from "../selection/selection-scope";
import type { GridFillMode } from "./fill-series";
import { GridCellValueSchema, type GridCellValue, type GridColumnValue } from "./record-model";

/** The most cells one command or one transaction may write. */
export const GRID_MAX_TRANSACTION_CELLS = 250_000;
/** The most rows one command may insert, delete or update. */
export const GRID_MAX_COMMAND_ROWS = 100_000;
/** The most commands one transaction may hold. */
export const GRID_MAX_TRANSACTION_COMMANDS = 1000;
/** The longest id the commands accept. */
export const GRID_MAX_ID_LENGTH = 512;

/** One cell to write. */
export interface GridCellWrite {
  readonly rowId: string;
  readonly columnId: string;
  readonly value: GridCellValue;
}

/** One cell, by id. */
export interface GridCellAddress {
  readonly rowId: string;
  readonly columnId: string;
}

/** A row to insert: its id, its index in the order after the rows before it are in, and its values. */
export interface GridRowInsert {
  readonly rowId: string;
  readonly index: number;
  readonly values: readonly GridColumnValue[];
}

/** A row's new values, for the columns named. */
export interface GridRowUpdate {
  readonly rowId: string;
  readonly values: readonly GridColumnValue[];
}

/** Which way a fill runs from its source. */
export type GridFillDirection = "down" | "up" | "left" | "right";

/** The spreadsheet's commands (spec §5.7), in the ubiquitous language: SetCells, ClearCells, PasteCells, FillRange, InsertRows, DeleteRows, UpdateRows, ApplyBulkAction. */
export type GridCommand =
  | { readonly type: "set-cells"; readonly cells: readonly GridCellWrite[] }
  | { readonly type: "clear-cells"; readonly cells: readonly GridCellAddress[] }
  | { readonly type: "paste-cells"; readonly cells: readonly GridCellWrite[] }
  | {
      readonly type: "fill-range";
      readonly direction: GridFillDirection;
      readonly mode: GridFillMode;
      readonly source: GridCellBlock;
      readonly target: GridCellBlock;
    }
  | { readonly type: "insert-rows"; readonly rows: readonly GridRowInsert[] }
  | { readonly type: "delete-rows"; readonly rowIds: readonly string[] }
  | { readonly type: "update-rows"; readonly rows: readonly GridRowUpdate[] }
  | {
      readonly type: "apply-bulk-action";
      /** The consumer's name for the action ("archive", "assign"). */
      readonly action: string;
      readonly target: GridBulkTarget;
      readonly confirmation: GridBulkConfirmation | null;
      /** What the action writes to each targeted row that is loaded; empty for an action with no visible change. */
      readonly values: readonly GridColumnValue[];
    };

const IdSchema = z.string().min(1).max(GRID_MAX_ID_LENGTH);
const IdListSchema = z.array(IdSchema).max(GRID_MAX_COMMAND_ROWS);
const ColumnValueSchema = z.object({ columnId: IdSchema, value: GridCellValueSchema });
const ColumnValuesSchema = z.array(ColumnValueSchema).max(GRID_MAX_COMMAND_ROWS);
const CellWriteSchema = z.object({ rowId: IdSchema, columnId: IdSchema, value: GridCellValueSchema });
const CellAddressSchema = z.object({ rowId: IdSchema, columnId: IdSchema });
const BlockSchema = z.object({ rowIds: IdListSchema.min(1), columnIds: IdListSchema.min(1) });
const CountSchema = z.number().int().nonnegative().nullable();

const BulkTargetSchema: z.ZodType<GridBulkTarget> = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("rows"), rowIds: IdListSchema }),
  z.object({
    kind: z.literal("all-matching"),
    queryKey: z.string().max(GRID_MAX_ID_LENGTH),
    excludedRowIds: IdListSchema,
    count: CountSchema,
  }),
]);

/** The schema of a command, with every size bounded. */
export const GridCommandSchema: z.ZodType<GridCommand> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("set-cells"), cells: z.array(CellWriteSchema).max(GRID_MAX_TRANSACTION_CELLS) }),
  z.object({ type: z.literal("clear-cells"), cells: z.array(CellAddressSchema).max(GRID_MAX_TRANSACTION_CELLS) }),
  z.object({ type: z.literal("paste-cells"), cells: z.array(CellWriteSchema).max(GRID_MAX_TRANSACTION_CELLS) }),
  z.object({
    type: z.literal("fill-range"),
    direction: z.enum(["down", "up", "left", "right"]),
    mode: z.enum(["series", "copy"]),
    source: BlockSchema,
    target: BlockSchema,
  }),
  z.object({
    type: z.literal("insert-rows"),
    rows: z
      .array(z.object({ rowId: IdSchema, index: z.number().int().nonnegative(), values: ColumnValuesSchema }))
      .max(GRID_MAX_COMMAND_ROWS),
  }),
  z.object({ type: z.literal("delete-rows"), rowIds: IdListSchema }),
  z.object({
    type: z.literal("update-rows"),
    rows: z.array(z.object({ rowId: IdSchema, values: ColumnValuesSchema })).max(GRID_MAX_COMMAND_ROWS),
  }),
  z.object({
    type: z.literal("apply-bulk-action"),
    action: z.string().min(1).max(GRID_MAX_ID_LENGTH),
    target: BulkTargetSchema,
    confirmation: z.object({ queryKey: z.string().max(GRID_MAX_ID_LENGTH), count: CountSchema }).nullable(),
    values: ColumnValuesSchema,
  }),
]);

/** Where a transaction came from, for its label and for the history. */
export type GridTransactionOrigin =
  | "edit"
  | "clear"
  | "paste"
  | "fill"
  | "rows"
  | "bulk-action"
  | "import"
  | "undo"
  | "redo"
  | "api";

/**
 * A group of commands that apply together or not at all: one edit, one paste, one fill, one import. `irreversible`
 * marks a change the server cannot take back (an email sent, a bulk action on every matching row); `compensates` names
 * the transaction an undo or a redo of a confirmed change answers. `supersedes` names a transaction the server
 * refused for a conflict, which the person chose to send again with their own values.
 */
export interface GridTransaction {
  readonly id: string;
  readonly origin: GridTransactionOrigin;
  readonly commands: readonly GridCommand[];
  readonly label?: string | undefined;
  readonly irreversible?: boolean | undefined;
  readonly compensates?: string | undefined;
  readonly supersedes?: string | undefined;
}

/** The schema of a transaction. */
export const GridTransactionSchema: z.ZodType<GridTransaction> = z.object({
  id: IdSchema,
  origin: z.enum(["edit", "clear", "paste", "fill", "rows", "bulk-action", "import", "undo", "redo", "api"]),
  commands: z.array(GridCommandSchema).min(1).max(GRID_MAX_TRANSACTION_COMMANDS),
  label: z.string().max(GRID_MAX_ID_LENGTH).optional(),
  irreversible: z.boolean().optional(),
  compensates: IdSchema.optional(),
  supersedes: IdSchema.optional(),
});
