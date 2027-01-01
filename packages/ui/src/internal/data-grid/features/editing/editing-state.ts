// Cell editing's state for one table (spec §5.7): the open editor and where it is drawn, the optimistic writes and
// their failures, the undo history, the rows that flash after a save, and the undos and redos in flight. It lives in
// the feature's own store (`createGridTableStores`), never in a grid slice: it is never saved, controlled or put in a
// URL. Every change is a pure function of the domain's editing module.

import {
  createGridCellEditHistory,
  type GridCellEditHistory,
  type GridCellEditSession,
  type GridCellWrites,
  idleGridCellEdit,
  noGridCellWrites,
} from "@repo/ui-kit-logic";
import type { DataTableEditSurface } from "@repo/ui/components/data-table-cells/editors/cell-editor-types";

/** The tone a row flashes when a save of one of its cells settles, and the command it settled. */
export interface GridEditFlash {
  readonly tone: "saved" | "error";
  readonly commandId: string;
}

/** An undo or a redo on its way: which step it moves. */
export interface GridHistoryMoveInFlight {
  readonly move: "undo" | "redo";
  readonly changeId: string;
}

/** Cell editing's state of one table. */
export interface GridEditingState {
  readonly session: GridCellEditSession;
  /** Where the open editor is drawn: the table, or a mobile card (both are in the page; CSS shows one). */
  readonly surface: DataTableEditSurface;
  /** The editor opened with a typed character. */
  readonly seeded: boolean;
  readonly writes: GridCellWrites;
  readonly history: GridCellEditHistory;
  readonly flashes: ReadonlyMap<string, GridEditFlash>;
  /** Undos and redos sent, by their command's id. */
  readonly moves: ReadonlyMap<string, GridHistoryMoveInFlight>;
}

/** Nothing open, nothing written, an empty history of `limit` steps. */
export function initialGridEditingState(limit?: number): GridEditingState {
  return {
    session: idleGridCellEdit(),
    surface: "table",
    seeded: false,
    writes: noGridCellWrites(),
    history: createGridCellEditHistory(limit),
    flashes: new Map(),
    moves: new Map(),
  };
}

/** The state with row `rowId` flashing, or no longer flashing when `flash` is `null`. */
export function withGridEditFlash(state: GridEditingState, rowId: string, flash: GridEditFlash | null): GridEditingState {
  const flashes = new Map(state.flashes);
  if (flash === null) flashes.delete(rowId);
  else flashes.set(rowId, flash);
  return { ...state, flashes };
}

/** The state without row `rowId`'s flash, when it is still the one command `commandId` left. */
export function endGridEditFlash(state: GridEditingState, rowId: string, commandId: string): GridEditingState {
  return state.flashes.get(rowId)?.commandId === commandId ? withGridEditFlash(state, rowId, null) : state;
}

/** The state with an undo or redo in flight as `commandId`, or settled when `move` is `null`. */
export function withGridHistoryMove(
  state: GridEditingState,
  commandId: string,
  move: GridHistoryMoveInFlight | null,
): GridEditingState {
  const moves = new Map(state.moves);
  if (move === null) moves.delete(commandId);
  else moves.set(commandId, move);
  return { ...state, moves };
}
