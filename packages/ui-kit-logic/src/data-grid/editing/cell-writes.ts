// The DataTable's optimistic cell writes (spec §5.7, CQRS write side). A committed edit shows at once, while its
// command is sent; how the command ends decides what the cell shows next:
// - applied: the written value stays until the rows are read again (the source catches up), then the rows speak;
// - rejected, or not sent at all: the cell rolls back to what the rows hold, and keeps the reason to show;
// - conflict: the cell rolls back too, to the server's value when the port says it, and keeps the conflict to show.
// Pure and immutable; keyed by cell, so the newest write of a cell is the one that counts, and an answer for an older
// write of the same cell changes nothing on screen.

import type { ApiRefusal } from "@repo/contracts";

import type { GridCommandResult } from "../types/grid-command";
import { areGridEditValuesEqual, type GridEditCell, gridEditCellKey, type GridEditValue } from "./edit-value";

/** Where a write came from: a commit, an undo or a redo. */
export type GridCellWriteOrigin = "edit" | "undo" | "redo";

/** One cell's write: its command, what the cell held before, what it writes, and how far it has got. */
export interface GridCellEditWrite {
  readonly commandId: string;
  readonly cell: GridEditCell;
  readonly previous: GridEditValue;
  readonly value: GridEditValue;
  readonly origin: GridCellWriteOrigin;
  readonly status: "pending" | "applied";
}

/** Why a cell's last write did not stick. */
export type GridCellFailure =
  | { readonly kind: "rejected"; readonly reason: string; readonly because?: ApiRefusal }
  | { readonly kind: "conflict"; readonly reason: string }
  | { readonly kind: "unavailable" };

/** Every cell's write and failure, by cell key. */
export interface GridCellWrites {
  readonly writes: ReadonlyMap<string, GridCellEditWrite>;
  readonly failures: ReadonlyMap<string, GridCellFailure>;
}

/** How a settled write ended, for the announcement and the history. */
export type GridCellWriteOutcome =
  | { readonly kind: "applied"; readonly write: GridCellEditWrite }
  | { readonly kind: "failed"; readonly write: GridCellEditWrite; readonly failure: GridCellFailure };

/** The state after a result, and how the write it answers ended (`null` when no write has that command id). */
export interface GridCellWriteSettled {
  readonly state: GridCellWrites;
  readonly outcome: GridCellWriteOutcome | null;
}

/** No writes, no failures. */
export function noGridCellWrites(): GridCellWrites {
  return { writes: new Map(), failures: new Map() };
}

/** The state with `write` pending on its cell: it is shown at once, and the cell's earlier failure is cleared. */
export function beginGridCellWrite(state: GridCellWrites, write: Omit<GridCellEditWrite, "status">): GridCellWrites {
  const key = gridEditCellKey(write.cell);
  const writes = new Map(state.writes);
  writes.set(key, { ...write, status: "pending" });
  const failures = new Map(state.failures);
  failures.delete(key);
  return { writes, failures };
}

/** The write with `commandId`, when it is still its cell's newest. */
function writeOf(state: GridCellWrites, commandId: string): GridCellEditWrite | null {
  return [...state.writes.values()].find((write: GridCellEditWrite): boolean => write.commandId === commandId) ?? null;
}

/** The reason a command did not apply. */
function failureOf(result: GridCommandResult | null): GridCellFailure | null {
  if (result === null) return { kind: "unavailable" };
  switch (result.kind) {
    case "applied":
      return null;
    case "rejected":
      return { kind: "rejected", reason: result.reason, ...(result.because === undefined ? {} : { because: result.because }) };
    case "conflict":
      return { kind: "conflict", reason: result.conflicts.at(0)?.message ?? "" };
  }
}

/** The server's value of `cell` in a conflict, when the port gave it. */
function serverValueOf(result: GridCommandResult | null, cell: GridEditCell): GridEditValue | undefined {
  if (result?.kind !== "conflict") return undefined;
  return result.cells.find((each): boolean => each.rowId === cell.rowId && each.columnId === cell.columnId)?.server;
}

/**
 * The state after the port answered the command `commandId` (`null` when the call itself failed). An answer for a write
 * a newer one replaced, or for none, changes nothing.
 */
export function settleGridCellWrite(
  state: GridCellWrites,
  commandId: string,
  result: GridCommandResult | null,
): GridCellWriteSettled {
  const write = writeOf(state, commandId);
  if (write === null) return { state, outcome: null };
  const key = gridEditCellKey(write.cell);
  const failure = failureOf(result);
  const writes = new Map(state.writes);
  if (failure === null) {
    writes.set(key, { ...write, status: "applied" });
    return { state: { writes, failures: state.failures }, outcome: { kind: "applied", write } };
  }
  const server = serverValueOf(result, write.cell);
  if (server === undefined) writes.delete(key);
  else writes.set(key, { ...write, value: server, status: "applied" });
  const failures = new Map(state.failures);
  failures.set(key, failure);
  return { state: { writes, failures }, outcome: { kind: "failed", write, failure } };
}

/**
 * What `cell` shows, given what the rows hold (`underlying`): a pending write's value; an applied write's value while
 * the rows still hold what it replaced (they have not been read again); otherwise the rows' own value.
 */
export function gridCellShownValue(state: GridCellWrites, cell: GridEditCell, underlying: GridEditValue): GridEditValue {
  const write = state.writes.get(gridEditCellKey(cell));
  if (write === undefined) return underlying;
  if (write.status === "pending" || areGridEditValuesEqual(underlying, write.previous)) return write.value;
  return underlying;
}

/** Whether a write was sent for `cell` and its answer has not come. */
export function isGridCellWritePending(state: GridCellWrites, cell: GridEditCell): boolean {
  return state.writes.get(gridEditCellKey(cell))?.status === "pending";
}

/** Whether any write of row `rowId` is waiting for its answer. */
export function isGridRowWritePending(state: GridCellWrites, rowId: string): boolean {
  return [...state.writes.values()].some(
    (write: GridCellEditWrite): boolean => write.status === "pending" && write.cell.rowId === rowId,
  );
}

/** Why `cell`'s last write did not stick, or `null`. */
export function gridCellFailure(state: GridCellWrites, cell: GridEditCell): GridCellFailure | null {
  return state.failures.get(gridEditCellKey(cell)) ?? null;
}

/** The state without `cell`'s failure, once the person has seen it (or edits the cell again). */
export function dismissGridCellFailure(state: GridCellWrites, cell: GridEditCell): GridCellWrites {
  const key = gridEditCellKey(cell);
  if (!state.failures.has(key)) return state;
  const failures = new Map(state.failures);
  failures.delete(key);
  return { writes: state.writes, failures };
}

/**
 * The state without the applied writes the rows have caught up with: those whose cell no longer holds what the write
 * replaced (`read` gives what the rows hold now). A cell the rows no longer have (`undefined`) lets its write go too.
 */
export function pruneGridCellWrites(
  state: GridCellWrites,
  read: (cell: GridEditCell) => GridEditValue | undefined,
): GridCellWrites {
  const kept = [...state.writes].filter(([, write]: readonly [string, GridCellEditWrite]): boolean => {
    if (write.status === "pending") return true;
    const underlying = read(write.cell);
    return underlying !== undefined && areGridEditValuesEqual(underlying, write.previous);
  });
  return kept.length === state.writes.size ? state : { writes: new Map(kept), failures: state.failures };
}
