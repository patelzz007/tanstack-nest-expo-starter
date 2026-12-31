// The command handlers: each applies one command to a draft of the record model and returns the command that undoes
// it, the changes it made, and whether a server could take it back. A command that cannot apply returns an error value
// and writes nothing: every check runs before the first write.

import { itemAt } from "../../list/item-at";
import { isBulkTargetConfirmed } from "../selection/selection-scope";
import {
  GRID_MAX_COMMAND_ROWS,
  GRID_MAX_TRANSACTION_CELLS,
  type GridCellWrite,
  type GridCommand,
  type GridRowInsert,
  type GridRowUpdate,
} from "./commands";
import { fillGridLine, type GridFillKind, type GridFormulaFiller } from "./fill-series";
import type { GridCellValue, GridColumnValue, GridModelDraft } from "./record-model";

/** What the handlers need from the consumer: how each column fills, and the formula engine's fill. */
export interface GridCommandContext {
  readonly fillKind?: ((columnId: string) => GridFillKind) | undefined;
  readonly formulaFiller?: GridFormulaFiller | undefined;
}

/** Why a command could not apply. */
export type GridCommandError =
  | { readonly code: "unknown-row"; readonly rowId: string }
  | { readonly code: "unknown-column"; readonly columnId: string }
  | { readonly code: "duplicate-row"; readonly rowId: string }
  | { readonly code: "invalid-index"; readonly rowId: string; readonly index: number }
  | { readonly code: "unconfirmed-bulk-action"; readonly action: string }
  | { readonly code: "invalid-fill" }
  | { readonly code: "too-large"; readonly limit: number };

/** One change a command made, for events, save marks and conflict checks. */
export type GridModelChange =
  | {
      readonly kind: "cell";
      readonly rowId: string;
      readonly columnId: string;
      readonly previous: GridCellValue;
      readonly value: GridCellValue;
    }
  | { readonly kind: "row-inserted"; readonly rowId: string; readonly index: number }
  | { readonly kind: "row-deleted"; readonly rowId: string; readonly index: number };

/**
 * Whether a change can be taken back once a server accepted it: `reversible` by a compensating command (its inverse),
 * or `irreversible` (spec §5.7: undo must not pretend to reverse it).
 */
export type GridReversibility = "reversible" | "irreversible";

/** A command that applied to the local model (the server's answer is Phase 1's `GridCommandResult`). */
export interface GridCommandHandled {
  readonly ok: true;
  readonly inverse: GridCommand;
  readonly changes: readonly GridModelChange[];
  readonly reversibility: GridReversibility;
}

/** A command that did not. */
export interface GridCommandRefused {
  readonly ok: false;
  readonly error: GridCommandError;
}

/** What handling one command gives. */
export type GridCommandOutcome = GridCommandHandled | GridCommandRefused;

/** `items` in reverse order, as a new array: Hermes, React Native's engine, has no `toReversed`. */
function reversedCopy<T>(items: readonly T[]): T[] {
  const copy = [...items];
  copy.reverse();
  return copy;
}

/** A refusal. */
function refuse(error: GridCommandError): GridCommandRefused {
  return { ok: false, error };
}

/** The first unknown row or column among cell writes, or a size over the bound. `null` when all is well. */
function checkCells(
  draft: GridModelDraft,
  cells: readonly { readonly rowId: string; readonly columnId: string }[],
): GridCommandError | null {
  if (cells.length > GRID_MAX_TRANSACTION_CELLS) {
    return { code: "too-large", limit: GRID_MAX_TRANSACTION_CELLS };
  }
  for (const { rowId, columnId } of cells) {
    if (!draft.hasRow(rowId)) {
      return { code: "unknown-row", rowId };
    }
    if (!draft.hasColumn(columnId)) {
      return { code: "unknown-column", columnId };
    }
  }
  return null;
}

/** The first unknown column among row values, or `null`. */
function checkColumns(draft: GridModelDraft, values: readonly GridColumnValue[]): GridCommandError | null {
  const unknown = values.find((value) => !draft.hasColumn(value.columnId));
  return unknown === undefined ? null : { code: "unknown-column", columnId: unknown.columnId };
}

/**
 * Writes cells that were checked. A cell written twice keeps its last value, and the inverse restores what it held
 * before the first write. Unchanged cells make no change and need no inverse.
 */
function writeCells(
  draft: GridModelDraft,
  cells: readonly GridCellWrite[],
): { inverse: GridCellWrite[]; changes: GridModelChange[] } {
  const previous = new Map<string, GridCellWrite>();
  for (const cell of cells) {
    const key = `${cell.rowId}\u0000${cell.columnId}`;
    if (!previous.has(key)) {
      previous.set(key, { rowId: cell.rowId, columnId: cell.columnId, value: draft.value(cell.rowId, cell.columnId) });
    }
    draft.setValue(cell.rowId, cell.columnId, cell.value);
  }
  const inverse: GridCellWrite[] = [];
  const changes: GridModelChange[] = [];
  for (const before of previous.values()) {
    const value = draft.value(before.rowId, before.columnId);
    if (value !== before.value) {
      inverse.push(before);
      changes.push({ kind: "cell", rowId: before.rowId, columnId: before.columnId, previous: before.value, value });
    }
  }
  return { inverse, changes };
}

/** SetCells, ClearCells and PasteCells: checked, then written; the inverse sets the old values back. */
function handleCellWrites(draft: GridModelDraft, cells: readonly GridCellWrite[]): GridCommandOutcome {
  const error = checkCells(draft, cells);
  if (error !== null) {
    return refuse(error);
  }
  const written = writeCells(draft, cells);
  return {
    ok: true,
    inverse: { type: "set-cells", cells: written.inverse },
    changes: written.changes,
    reversibility: "reversible",
  };
}

/** Whether two id lists are the same ids in the same order. */
function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => right.at(index) === id);
}

/**
 * FillRange: each line of the source (a column for a fill up or down, a row for left or right) continues over the
 * target, nearest cell first. The target must share the source's columns (up, down) or rows (left, right).
 */
function handleFill(
  draft: GridModelDraft,
  command: Extract<GridCommand, { type: "fill-range" }>,
  context: GridCommandContext,
): GridCommandOutcome {
  const vertical = command.direction === "down" || command.direction === "up";
  const forwards = command.direction === "down" || command.direction === "right";
  const { source, target } = command;
  if (!(vertical ? sameIds(source.columnIds, target.columnIds) : sameIds(source.rowIds, target.rowIds))) {
    return refuse({ code: "invalid-fill" });
  }
  const sourceCells = source.rowIds.flatMap((rowId) => source.columnIds.map((columnId) => ({ rowId, columnId })));
  const targetCells = target.rowIds.flatMap((rowId) => target.columnIds.map((columnId) => ({ rowId, columnId })));
  const error = checkCells(draft, sourceCells) ?? checkCells(draft, targetCells);
  if (error !== null) {
    return refuse(error);
  }
  const lines = vertical ? source.columnIds : source.rowIds;
  const writes: GridCellWrite[] = [];
  for (const line of lines) {
    const along = vertical ? source.rowIds : source.columnIds;
    const values = along.map((id) => (vertical ? draft.value(id, line) : draft.value(line, id)));
    const targets = vertical ? target.rowIds : target.columnIds;
    const ordered = forwards ? targets : reversedCopy(targets);
    const filled = fillGridLine(forwards ? values : reversedCopy(values), ordered.length, {
      kind: context.fillKind?.(vertical ? line : itemAt(source.columnIds, forwards ? -1 : 0, line)) ?? "auto",
      mode: command.mode,
      axis: vertical ? "rows" : "columns",
      forwards,
      formulaFiller: context.formulaFiller,
    });
    ordered.forEach((id, offset): void => {
      const value = itemAt(filled, offset, null);
      writes.push(vertical ? { rowId: id, columnId: line, value } : { rowId: line, columnId: id, value });
    });
  }
  const written = writeCells(draft, writes);
  return {
    ok: true,
    inverse: { type: "set-cells", cells: written.inverse },
    changes: written.changes,
    reversibility: "reversible",
  };
}

/** InsertRows: new ids only, each at an index the order has room for once the rows before it are in. */
function handleInsert(draft: GridModelDraft, rows: readonly GridRowInsert[]): GridCommandOutcome {
  if (rows.length > GRID_MAX_COMMAND_ROWS) {
    return refuse({ code: "too-large", limit: GRID_MAX_COMMAND_ROWS });
  }
  // A copy sorted as a statement: Hermes, React Native's engine, has no `toSorted`.
  const ordered = [...rows];
  ordered.sort((left, right) => left.index - right.index);
  const seen = new Set<string>();
  let length = draft.rowIds().length;
  for (const row of ordered) {
    if (draft.hasRow(row.rowId) || seen.has(row.rowId)) {
      return refuse({ code: "duplicate-row", rowId: row.rowId });
    }
    if (row.index > length) {
      return refuse({ code: "invalid-index", rowId: row.rowId, index: row.index });
    }
    const error = checkColumns(draft, row.values);
    if (error !== null) {
      return refuse(error);
    }
    seen.add(row.rowId);
    length += 1;
  }
  for (const row of ordered) {
    draft.insertRow(row.rowId, row.index, row.values);
  }
  return {
    ok: true,
    inverse: { type: "delete-rows", rowIds: ordered.map((row) => row.rowId) },
    changes: ordered.map((row): GridModelChange => ({ kind: "row-inserted", rowId: row.rowId, index: row.index })),
    reversibility: "reversible",
  };
}

/** DeleteRows: known ids only; the inverse puts each row back where it was, with its values. */
function handleDelete(draft: GridModelDraft, rowIds: readonly string[]): GridCommandOutcome {
  if (rowIds.length > GRID_MAX_COMMAND_ROWS) {
    return refuse({ code: "too-large", limit: GRID_MAX_COMMAND_ROWS });
  }
  const unknown = rowIds.find((rowId) => !draft.hasRow(rowId));
  if (unknown !== undefined) {
    return refuse({ code: "unknown-row", rowId: unknown });
  }
  const removed = draft.removeRows(new Set(rowIds));
  return {
    ok: true,
    inverse: {
      type: "insert-rows",
      rows: removed.map((row): GridRowInsert => ({ rowId: row.rowId, index: row.index, values: row.values })),
    },
    changes: removed.map((row): GridModelChange => ({ kind: "row-deleted", rowId: row.rowId, index: row.index })),
    reversibility: "reversible",
  };
}

/** The old values of written cells, grouped back into row updates. */
function asRowUpdates(writes: readonly GridCellWrite[]): GridRowUpdate[] {
  const rows = new Map<string, GridColumnValue[]>();
  for (const write of writes) {
    const values = rows.get(write.rowId) ?? [];
    values.push({ columnId: write.columnId, value: write.value });
    rows.set(write.rowId, values);
  }
  return [...rows].map(([rowId, values]): GridRowUpdate => ({ rowId, values }));
}

/** UpdateRows: several columns of several rows at once; the inverse is an update of the old values. */
function handleUpdate(draft: GridModelDraft, rows: readonly GridRowUpdate[]): GridCommandOutcome {
  if (rows.length > GRID_MAX_COMMAND_ROWS) {
    return refuse({ code: "too-large", limit: GRID_MAX_COMMAND_ROWS });
  }
  const cells = rows.flatMap((row) =>
    row.values.map((value): GridCellWrite => ({ rowId: row.rowId, columnId: value.columnId, value: value.value })),
  );
  const error = checkCells(draft, cells);
  if (error !== null) {
    return refuse(error);
  }
  const written = writeCells(draft, cells);
  return {
    ok: true,
    inverse: { type: "update-rows", rows: asRowUpdates(written.inverse) },
    changes: written.changes,
    reversibility: "reversible",
  };
}

/**
 * ApplyBulkAction: everything matching runs only with a confirmation of the same query and count (answer 56). Its
 * values are written to the targeted rows that are loaded. A local undo can restore only those, so an action that
 * reaches rows that are not loaded, or that changes nothing visible, is irreversible once the server accepted it.
 */
function handleBulkAction(
  draft: GridModelDraft,
  command: Extract<GridCommand, { type: "apply-bulk-action" }>,
): GridCommandOutcome {
  const { target } = command;
  if (!isBulkTargetConfirmed(target, command.confirmation)) {
    return refuse({ code: "unconfirmed-bulk-action", action: command.action });
  }
  const columnError = checkColumns(draft, command.values);
  if (columnError !== null) {
    return refuse(columnError);
  }
  const excluded = new Set(target.kind === "all-matching" ? target.excludedRowIds : []);
  const loaded =
    target.kind === "rows"
      ? target.rowIds.filter((rowId) => draft.hasRow(rowId))
      : draft.rowIds().filter((rowId) => !excluded.has(rowId));
  const cells = loaded.flatMap((rowId) =>
    command.values.map((value): GridCellWrite => ({ rowId, columnId: value.columnId, value: value.value })),
  );
  if (cells.length > GRID_MAX_TRANSACTION_CELLS) {
    return refuse({ code: "too-large", limit: GRID_MAX_TRANSACTION_CELLS });
  }
  const written = writeCells(draft, cells);
  const reachesOnlyLoaded = target.kind === "rows" && loaded.length === target.rowIds.length;
  return {
    ok: true,
    inverse: { type: "update-rows", rows: asRowUpdates(written.inverse) },
    changes: written.changes,
    reversibility: reachesOnlyLoaded && command.values.length > 0 ? "reversible" : "irreversible",
  };
}

/** Applies one command to a draft. */
export function handleGridCommand(draft: GridModelDraft, command: GridCommand, context: GridCommandContext): GridCommandOutcome {
  switch (command.type) {
    case "set-cells":
    case "paste-cells":
      return handleCellWrites(draft, command.cells);
    case "clear-cells":
      return handleCellWrites(
        draft,
        command.cells.map((cell): GridCellWrite => ({ rowId: cell.rowId, columnId: cell.columnId, value: null })),
      );
    case "fill-range":
      return handleFill(draft, command, context);
    case "insert-rows":
      return handleInsert(draft, command.rows);
    case "delete-rows":
      return handleDelete(draft, command.rowIds);
    case "update-rows":
      return handleUpdate(draft, command.rows);
    case "apply-bulk-action":
      return handleBulkAction(draft, command);
  }
}
