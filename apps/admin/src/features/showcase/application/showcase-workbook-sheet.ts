// A Spreadsheet over one sheet of a showcase dataset's workbook (#51, D22): the sheet's rows come from the API in the
// sheet's order, each cell as typed (a formula as its `=` text), and a save sets the cells it changed there, all or
// none. A sheet's formulas name cells by position, so it is never sorted, filtered or searched. A column that is a
// field of the dataset's rows (a line's confidence, a project's decision) is read from those rows by the example's
// parser and saved to them as a row change, so the key figures and the other examples see it.
//
// This is the showcase's application layer: the examples call it, and only it knows how a sheet is read and saved.

import {
  createGridQueryAdapter,
  type GridCommandPort,
  type GridQueryPort,
  type GridTransactionCommand,
  type ShowcaseRowParser,
  showcaseWorkbookSheetSource,
  useApiClient,
} from "@repo/query";
import * as React from "react";

import { type ShowcaseRowWrite, useShowcaseRowCommands } from "./showcase-dataset-source";
import { cellRowWrites, type SheetCellChange, type SheetValueOf } from "./showcase-sheet-writes";

/**
 * The read port of a sheet of `datasetId`'s workbook: `rowSchema` reads each row, and may join it to the dataset's
 * rows. Give the same `rowSchema` on every render while the rows it joins are the same.
 */
export function useShowcaseWorkbookSheet<TRow>(
  datasetId: string,
  sheetId: string,
  rowSchema: ShowcaseRowParser<TRow>,
): GridQueryPort<TRow> {
  const client = useApiClient();
  return React.useMemo(
    (): GridQueryPort<TRow> => createGridQueryAdapter(client, showcaseWorkbookSheetSource(datasetId, sheetId, rowSchema)),
    [client, datasetId, sheetId, rowSchema],
  );
}

/** No column of the sheet is a field of the dataset's rows. */
const NO_ROW_FIELDS: ReadonlySet<string> = new Set();

/**
 * The writes of one save of a workbook's sheet: the changed cells of the sheet's own columns in one cells change, and
 * those of `rowFields` as row changes of the dataset, each saved as `valueOf` says. `null` when the save adds or removes a row, which a sheet of a
 * workbook does not do, so the save is refused and rolled back.
 */
export function workbookSheetWrites(
  datasetId: string,
  sheetId: string,
  command: GridTransactionCommand,
  rowFields: ReadonlySet<string> = NO_ROW_FIELDS,
  valueOf?: SheetValueOf,
): readonly ShowcaseRowWrite[] | null {
  const cells: SheetCellChange[] = [];
  const fields: SheetCellChange[] = [];
  for (const change of command.changes) {
    if (change.kind !== "cell") return null;
    const cell = { rowId: change.rowId, columnId: change.columnId, value: change.value };
    if (rowFields.has(change.columnId)) fields.push(cell);
    else cells.push(cell);
  }
  const rowWrites = cellRowWrites(datasetId, fields, valueOf);
  const cellWrites: ShowcaseRowWrite[] = cells.length === 0 ? [] : [{ kind: "changeCells", datasetId, sheetId, changes: cells }];
  return [...cellWrites, ...rowWrites];
}

/**
 * The write port of a sheet of `datasetId`'s workbook: each save sets its cells with
 * `PATCH /showcase-datasets/:id/workbook/:sheetId/cells`, and a cell of `rowFields` is its row's field, sent as
 * `PATCH /showcase-datasets/:id/rows/:rowId`, with the value `valueOf` makes of it (a choice typed in any case as the
 * choice). Give the same `rowFields` and `valueOf` on every render.
 */
export function useShowcaseWorkbookCommands(
  datasetId: string,
  sheetId: string,
  rowFields: ReadonlySet<string> = NO_ROW_FIELDS,
  valueOf?: SheetValueOf,
): GridCommandPort<GridTransactionCommand> {
  const route = React.useCallback(
    (command: GridTransactionCommand): readonly ShowcaseRowWrite[] | null =>
      workbookSheetWrites(datasetId, sheetId, command, rowFields, valueOf),
    [datasetId, sheetId, rowFields, valueOf],
  );
  return useShowcaseRowCommands(route);
}
