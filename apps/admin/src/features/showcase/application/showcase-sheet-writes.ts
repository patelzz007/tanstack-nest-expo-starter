// A Spreadsheet's saves on a showcase dataset (#51): the sheet works out what each change did to its cells (a typed
// value, a cleared range, a paste, a fill, an undo), and every cell it changed is the field of its column on its row
// on the API. A row's cells go in one change, with no version: the last write wins, as a showcase row has one editor.
// The API checks each value against its field and its domain rules, and a refusal comes back on the cells, rolled back.
//
// This is the showcase's application layer: the examples call it, and only it knows how a sheet's save is sent.

import type { GridCellValue, GridCommandPort, GridTransactionCommand } from "@repo/query";
import * as React from "react";

import { type ShowcaseRowWrite, useShowcaseRowCommands } from "./showcase-dataset-source";

/** The value a column's field is saved with, from what its cell holds: the cell's own value unless a sheet says. */
export type SheetValueOf = (columnId: string, value: GridCellValue) => GridCellValue;

/** A cell's value as it is, for a sheet whose fields take what its cells hold. */
function asTyped(_columnId: string, value: GridCellValue): GridCellValue {
  return value;
}

/**
 * The row changes of one save of a sheet over `datasetId`: each changed cell is its column's field, saved as `valueOf`
 * says, a row's fields sent together. `null` when the save adds or removes a row, which a sheet's own rows do not do
 * here (a button asks the API for that), so the save is refused and rolled back.
 */
export function sheetRowWrites(
  datasetId: string,
  command: GridTransactionCommand,
  valueOf: SheetValueOf = asTyped,
): readonly ShowcaseRowWrite[] | null {
  const cells: SheetCellChange[] = [];
  for (const change of command.changes) {
    if (change.kind !== "cell") return null;
    cells.push(change);
  }
  return cellRowWrites(datasetId, cells, valueOf);
}

/** One cell a save changed: its row, its column and its value now. */
export interface SheetCellChange {
  readonly rowId: string;
  readonly columnId: string;
  readonly value: GridCellValue;
}

/** The row changes of some changed cells: each cell is its column's field, saved as `valueOf` says, a row's fields together. */
export function cellRowWrites(
  datasetId: string,
  cells: readonly SheetCellChange[],
  valueOf: SheetValueOf = asTyped,
): readonly ShowcaseRowWrite[] {
  const byRow = new Map<string, Map<string, GridCellValue>>();
  for (const change of cells) {
    const fields = byRow.get(change.rowId) ?? new Map<string, GridCellValue>();
    fields.set(change.columnId, valueOf(change.columnId, change.value));
    byRow.set(change.rowId, fields);
  }
  return [...byRow].map(([rowId, fields]): ShowcaseRowWrite => {
    const only = fields.size === 1 ? [...fields.keys()].at(0) : undefined;
    const changes = Object.fromEntries(fields);
    return only === undefined
      ? { datasetId, rowId, changes, version: null }
      : { datasetId, rowId, columnId: only, changes, version: null };
  });
}

/**
 * The write port of a sheet over one dataset: each save is sent as `PATCH /showcase-datasets/:id/rows/:rowId` for each
 * row it changed. `valueOf` turns a cell's value into its field's, such as a code typed in any case into the code, and
 * must be the same function on every render.
 */
export function useShowcaseSheetCommands(datasetId: string, valueOf?: SheetValueOf): GridCommandPort<GridTransactionCommand> {
  const route = React.useCallback(
    (command: GridTransactionCommand): readonly ShowcaseRowWrite[] | null => sheetRowWrites(datasetId, command, valueOf),
    [datasetId, valueOf],
  );
  return useShowcaseRowCommands(route);
}
