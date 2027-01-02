// Undo and redo of DataTable cell edits (owner answer 48: 100 steps by default, configurable), pure and bounded like the
// Spreadsheet's transaction history (`transactions/history.ts`, whose limits it shares). A step is one cell's change,
// named by the command that made it; undoing sends the old value back as a new command, so the server hears an undo as
// an ordinary edit (CQRS compensation). A step the server refused is dropped, and an undo or redo it refused moves back.
// The Spreadsheet's history holds whole transactions of spreadsheet values; a records table's cell holds typed values
// (a list of choices among them), so its steps are cell changes.

import { z } from "zod";

import { GRID_DEFAULT_HISTORY_LIMIT, GRID_MAX_HISTORY_LIMIT } from "../transactions/history";
import type { GridEditCell, GridEditValue } from "./edit-value";

/** One undoable step: which command made it, on which cell, from what to what. */
export interface GridCellChange {
  readonly id: string;
  readonly cell: GridEditCell;
  readonly before: GridEditValue;
  readonly after: GridEditValue;
}

/** The history: done steps (oldest first; undo takes the last) and undone ones (redo takes the last). */
export interface GridCellEditHistory {
  readonly limit: number;
  readonly past: readonly GridCellChange[];
  readonly future: readonly GridCellChange[];
}

/** A step taken for undo or redo, and the history after it. */
export interface GridCellHistoryMove {
  readonly change: GridCellChange;
  readonly history: GridCellEditHistory;
}

const LimitSchema = z.number().int().min(1).max(GRID_MAX_HISTORY_LIMIT).catch(GRID_DEFAULT_HISTORY_LIMIT);

/** An empty history. A limit that is not a whole number from 1 to `GRID_MAX_HISTORY_LIMIT` is read as the default, 100. */
export function createGridCellEditHistory(limit: number = GRID_DEFAULT_HISTORY_LIMIT): GridCellEditHistory {
  return { limit: LimitSchema.parse(limit), past: [], future: [] };
}

/** The history after a new step: undo reaches it, the oldest step falls off past the limit, and nothing is left to redo. */
export function recordGridCellChange(history: GridCellEditHistory, change: GridCellChange): GridCellEditHistory {
  return { limit: history.limit, past: [...history.past, change].slice(-history.limit), future: [] };
}

/** Takes the last done step for undo: it moves to the redo side. `null` when there is nothing to undo. */
export function undoGridCellChange(history: GridCellEditHistory): GridCellHistoryMove | null {
  const change = history.past.at(-1);
  if (change === undefined) return null;
  return { change, history: { limit: history.limit, past: history.past.slice(0, -1), future: [...history.future, change] } };
}

/** Takes the last undone step for redo: it moves back to the done side. `null` when there is nothing to redo. */
export function redoGridCellChange(history: GridCellEditHistory): GridCellHistoryMove | null {
  const change = history.future.at(-1);
  if (change === undefined) return null;
  return { change, history: { limit: history.limit, past: [...history.past, change], future: history.future.slice(0, -1) } };
}

/** The history without the step `id`: the server refused it, so it never happened and there is nothing to undo. */
export function dropGridCellChange(history: GridCellEditHistory, id: string): GridCellEditHistory {
  const keep = (change: GridCellChange): boolean => change.id !== id;
  return { limit: history.limit, past: history.past.filter(keep), future: history.future.filter(keep) };
}

/**
 * Takes back an undo or a redo of step `id` that the server refused: an undone step returns to the done side, a
 * redone one to the undone side. Nothing changes when the step is not where the move put it.
 */
export function revertGridCellHistoryMove(history: GridCellEditHistory, move: "undo" | "redo", id: string): GridCellEditHistory {
  const from = move === "undo" ? history.future : history.past;
  const change = from.find((candidate: GridCellChange): boolean => candidate.id === id);
  if (change === undefined) return history;
  const rest = from.filter((candidate: GridCellChange): boolean => candidate !== change);
  return move === "undo"
    ? { limit: history.limit, past: [...history.past, change], future: rest }
    : { limit: history.limit, past: rest, future: [...history.future, change] };
}
