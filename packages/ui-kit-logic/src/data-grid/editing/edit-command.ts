// The DataTable's cell edit command (CQRS write side, ADR-0034): one cell of one row set to a value, sent to the
// consumer's `GridCommandPort`, which answers applied, rejected or conflict and never returns rows. `previous` is what
// the person saw before, so a server can detect that someone else changed the cell meanwhile (answer 37); `origin`
// says whether the person typed it or it undoes or redoes an earlier edit.

import { z } from "zod";

import type { GridCommandBase } from "../types/grid-command";
import type { GridCellWriteOrigin } from "./cell-writes";
import { GRID_MAX_EDIT_ID_LENGTH, GridEditValueSchema, type GridEditValue } from "./edit-value";

/** Set one cell. */
export interface GridCellEditCommand extends GridCommandBase<"cell.edit"> {
  readonly rowId: string;
  readonly columnId: string;
  readonly value: GridEditValue;
  readonly previous: GridEditValue;
  readonly origin: GridCellWriteOrigin;
}

const IdSchema = z.string().min(1).max(GRID_MAX_EDIT_ID_LENGTH);

/** The schema of a cell edit command, every size bounded, for a server or a port that reads one from the wire. */
export const GridCellEditCommandSchema: z.ZodType<GridCellEditCommand> = z.object({
  type: z.literal("cell.edit"),
  commandId: IdSchema,
  rowId: IdSchema,
  columnId: IdSchema,
  value: GridEditValueSchema,
  previous: GridEditValueSchema,
  origin: z.enum(["edit", "undo", "redo"]),
});

/** The command that writes `value` over `previous` in one cell. */
export function gridCellEditCommand(
  commandId: string,
  write: {
    readonly cell: { readonly rowId: string; readonly columnId: string };
    readonly value: GridEditValue;
    readonly previous: GridEditValue;
    readonly origin: GridCellWriteOrigin;
  },
): GridCellEditCommand {
  return {
    type: "cell.edit",
    commandId,
    rowId: write.cell.rowId,
    columnId: write.cell.columnId,
    value: write.value,
    previous: write.previous,
    origin: write.origin,
  };
}
