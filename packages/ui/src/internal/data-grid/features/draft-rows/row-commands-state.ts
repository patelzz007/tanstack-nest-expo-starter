// The row commands' state for one table: which rows have a command in flight or a failure to show, and the Undo
// offered after a soft delete. It lives in the feature's own store (`createGridTableStores`), not in a grid slice.

import type { GridRowDeleteCommand, GridRowDuplicateCommand, GridRowRestoreCommand } from "@repo/ui-kit-logic";

/** The commands a row's menu sends. */
export type GridRowCommand = GridRowDuplicateCommand | GridRowDeleteCommand | GridRowRestoreCommand;

/** A row's command in flight, or the reason its last command did not apply. */
export type GridRowCommandStatus = { readonly kind: "pending" } | { readonly kind: "failed"; readonly message: string };

/** The Undo offered after a row was deleted softly, and how its restore is going. */
export interface GridUndoDelete {
  readonly rowId: string;
  /** The row's name when it was deleted, for the notice. */
  readonly label: string;
  readonly pending: boolean;
  readonly error: string | null;
}

/** Every row command's state of one table. */
export interface GridRowCommandsState {
  readonly rows: ReadonlyMap<string, GridRowCommandStatus>;
  readonly undo: GridUndoDelete | null;
}

/** Nothing in flight, nothing failed, nothing to undo. */
export function noGridRowCommands(): GridRowCommandsState {
  return { rows: new Map(), undo: null };
}

/** The state with row `rowId` at `status`, or with nothing to show for it when `status` is `null`. */
export function withRowCommandStatus(
  state: GridRowCommandsState,
  rowId: string,
  status: GridRowCommandStatus | null,
): GridRowCommandsState {
  const rows = new Map(state.rows);
  if (status === null) rows.delete(rowId);
  else rows.set(rowId, status);
  return { ...state, rows };
}

/** The Undo after `command` applied to row `rowId`: offered after a soft delete, gone once that row is restored. */
export function undoAfter(
  undo: GridUndoDelete | null,
  command: GridRowCommand,
  rowId: string,
  label: string,
): GridUndoDelete | null {
  switch (command.type) {
    case "row.delete":
      return command.mode === "soft" ? { rowId, label, pending: false, error: null } : undo;
    case "row.restore":
      return undo?.rowId === rowId ? null : undo;
    case "row.duplicate":
      return undo;
  }
}
