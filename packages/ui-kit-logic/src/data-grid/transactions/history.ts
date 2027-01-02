// Undo and redo, over transactions (owner answer 48: 100 by default, configurable). Pure and immutable. The history
// holds each transaction and its inverse, never the rows, and it is bounded: the oldest entry drops off the end.

import { z } from "zod";

import type { GridReversibility } from "./command-handlers";
import { GridTransactionSchema, type GridTransaction } from "./commands";

/** How many transactions undo reaches back by default. */
export const GRID_DEFAULT_HISTORY_LIMIT = 100;
/** The largest limit the history accepts. */
export const GRID_MAX_HISTORY_LIMIT = 10_000;

const HistoryLimitSchema = z.number().int().min(1).max(GRID_MAX_HISTORY_LIMIT).catch(GRID_DEFAULT_HISTORY_LIMIT);

/** One undoable step: what was done, what undoes it, and whether a server could take it back. */
export interface GridHistoryEntry {
  readonly transaction: GridTransaction;
  readonly inverse: GridTransaction;
  readonly reversibility: GridReversibility;
}

/** The history: done steps (oldest first; undo takes the last) and undone ones (redo takes the last). */
export interface GridHistory {
  readonly limit: number;
  readonly past: readonly GridHistoryEntry[];
  readonly future: readonly GridHistoryEntry[];
}

/** An empty history. A limit that is not a whole number from 1 to `GRID_MAX_HISTORY_LIMIT` is read as the default. */
export function createGridHistory(limit: number = GRID_DEFAULT_HISTORY_LIMIT): GridHistory {
  return { limit: HistoryLimitSchema.parse(limit), past: [], future: [] };
}

/** The history after a new step: undo reaches it, and nothing undone before it can be redone any more. */
export function recordGridHistory(history: GridHistory, entry: GridHistoryEntry): GridHistory {
  return { limit: history.limit, past: [...history.past, entry].slice(-history.limit), future: [] };
}

/** Takes the last done step for undo: it moves to the redo side. `null` when there is nothing to undo. */
export function undoGridHistory(
  history: GridHistory,
): { readonly entry: GridHistoryEntry; readonly history: GridHistory } | null {
  const entry = history.past.at(-1);
  if (entry === undefined) {
    return null;
  }
  return { entry, history: { limit: history.limit, past: history.past.slice(0, -1), future: [...history.future, entry] } };
}

/** Takes the last undone step for redo: it moves back to the done side. `null` when there is nothing to redo. */
export function redoGridHistory(
  history: GridHistory,
): { readonly entry: GridHistoryEntry; readonly history: GridHistory } | null {
  const entry = history.future.at(-1);
  if (entry === undefined) {
    return null;
  }
  return {
    entry,
    history: { limit: history.limit, past: [...history.past, entry], future: history.future.slice(0, -1) },
  };
}

/** The history without the step of a transaction the server refused: it never happened, so there is nothing to undo. */
export function dropGridHistoryEntry(history: GridHistory, transactionId: string): GridHistory {
  return {
    limit: history.limit,
    past: history.past.filter((entry) => entry.transaction.id !== transactionId),
    future: history.future.filter((entry) => entry.transaction.id !== transactionId),
  };
}

/**
 * Takes back a move whose transaction the server refused: an undo's step returns to the done side, a redo's to the
 * undone side. The step is found by its transaction's id; nothing changes when it is not there.
 */
export function revertGridHistoryMove(history: GridHistory, move: "undo" | "redo", transactionId: string): GridHistory {
  const from = move === "undo" ? history.future : history.past;
  const entry = from.find((candidate) => candidate.transaction.id === transactionId);
  if (entry === undefined) {
    return history;
  }
  const rest = from.filter((candidate) => candidate !== entry);
  return move === "undo"
    ? { limit: history.limit, past: [...history.past, entry], future: rest }
    : { limit: history.limit, past: rest, future: [...history.future, entry] };
}

const EntrySchema = z.object({
  transaction: GridTransactionSchema,
  inverse: GridTransactionSchema,
  reversibility: z.enum(["reversible", "irreversible"]),
});

const SerializedHistorySchema = z.object({
  version: z.literal(1),
  limit: z.number().int().min(1).max(GRID_MAX_HISTORY_LIMIT),
  past: z.array(EntrySchema).max(GRID_MAX_HISTORY_LIMIT),
  future: z.array(EntrySchema).max(GRID_MAX_HISTORY_LIMIT),
});

/** The history as JSON, to keep a local spreadsheet's undo across a reload. */
export function serializeGridHistory(history: GridHistory): string {
  return JSON.stringify({ version: 1, limit: history.limit, past: history.past, future: history.future });
}

/**
 * A history read back from `serializeGridHistory`'s JSON, every transaction checked and bounded. `null` when the text
 * is not such a history (the caller warns and starts empty). Only a local history should be kept: a server's
 * confirmations do not survive a reload.
 */
export function parseGridHistory(serialized: string): GridHistory | null {
  let parsed: ReturnType<typeof SerializedHistorySchema.safeParse>;
  try {
    parsed = SerializedHistorySchema.safeParse(JSON.parse(serialized));
  } catch {
    return null;
  }
  if (!parsed.success || parsed.data.past.length > parsed.data.limit || parsed.data.future.length > parsed.data.limit) {
    return null;
  }
  return { limit: parsed.data.limit, past: parsed.data.past, future: parsed.data.future };
}
