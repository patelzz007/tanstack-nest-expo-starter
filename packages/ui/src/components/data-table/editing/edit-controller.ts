// What the parts of one table's cell editing share, and what they do (spec §5.7). Opening, drafting, committing and
// cancelling follow the domain's edit session; a commit becomes a `cell.edit` command sent to the consumer's
// `GridCommandPort` (CQRS): the cell shows the new value at once, is marked while the command is on its way, flashes
// its row saved or refused when it ends, and rolls back on a rejection or a conflict. A table of local rows with no
// port still edits: the consumer's `onCellEdit` takes each change and updates its rows. Undo and redo send the earlier
// value back as a new command, so the server hears them as edits. Everything is said through the grid's one polite
// region.

import {
  beginGridCellWrite,
  cancelGridCellEdit,
  commitGridCellEdit,
  draftGridCellEdit,
  dropGridCellChange,
  type GridCellChange,
  type GridCellEditCheck,
  type GridCellEditCommand,
  type GridCellFailure,
  gridCellEditCommand,
  type GridCellWriteOrigin,
  type GridCommandPort,
  type GridCommandResult,
  type GridEditCell,
  type GridEditDraft,
  type GridEditValue,
  recordGridCellChange,
  redoGridCellChange,
  revertGridCellHistoryMove,
  settleGridCellWrite,
  startGridCellEdit,
  undoGridCellChange,
} from "@repo/ui-kit-logic";
import type { DataTableEditSurface } from "@repo/ui/components/data-table-cells/editors/cell-editor-types";
import { executeGridCommand } from "@repo/ui/internal/data-grid/features/draft-rows/command-call";
import type { EditingLabels } from "@repo/ui/internal/data-grid/features/editing/editing-labels";
import {
  endGridEditFlash,
  type GridEditingState,
  withGridEditFlash,
  withGridHistoryMove,
} from "@repo/ui/internal/data-grid/features/editing/editing-state";
import { refusalReason } from "@repo/ui/internal/data-grid/refusals/refusal-reason";

import type { GridTableStore } from "../rows/table-store";

/** One change as the consumer's `onCellEdit` hears it. */
export interface DataTableCellEdit {
  readonly rowId: string;
  readonly columnId: string;
  readonly value: GridEditValue;
  readonly previous: GridEditValue;
  readonly origin: GridCellWriteOrigin;
}

/** How long, in ms, a row keeps its saved or refused status after a save, so the row motion flashes it once. */
export const EDIT_FLASH_MS = 1200;

/** What every part of one table's editing shares. */
export interface DataTableEditingContext {
  readonly store: GridTableStore<GridEditingState>;
  /** Where the commands go; `null` for local rows, which `onCellEdit` updates. */
  readonly port: GridCommandPort<GridCellEditCommand> | null;
  readonly onCellEdit: ((edit: DataTableCellEdit) => void) | null;
  readonly history: boolean;
  readonly newCommandId: () => string;
  readonly labels: EditingLabels;
}

/** What the controller says and names: the grid's announcer, and a cell's column and row in words. */
export interface DataTableEditingVoice {
  readonly announce: (message: string) => void;
  readonly names: (cell: GridEditCell) => { readonly column: string; readonly row: string };
}

/** Opens the editor on `cell` in `surface` with `draft`, and says so. */
export function openCellEditor(
  context: DataTableEditingContext,
  voice: DataTableEditingVoice,
  open: {
    readonly cell: GridEditCell;
    readonly initial: GridEditValue;
    readonly draft: GridEditDraft;
    readonly surface: DataTableEditSurface;
    readonly seeded: boolean;
  },
): void {
  context.store.update((state: GridEditingState): GridEditingState => ({
    ...state,
    session: startGridCellEdit(open.cell, open.initial, open.draft),
    surface: open.surface,
    seeded: open.seeded,
  }));
  const { column, row } = voice.names(open.cell);
  voice.announce(context.labels.editing(column, row));
}

/** Changes the open editor's draft; a draft already refused is checked again with `check`. */
export function changeCellDraft(context: DataTableEditingContext, draft: GridEditDraft, check: GridCellEditCheck): void {
  context.store.update((state: GridEditingState): GridEditingState => ({
    ...state,
    session: draftGridCellEdit(state.session, draft, check),
  }));
}

/** Closes the open editor on purpose, and says so. */
export function cancelCellEditor(context: DataTableEditingContext, voice: DataTableEditingVoice): void {
  if (context.store.get().session.status === "idle") return;
  context.store.update((state: GridEditingState): GridEditingState => ({ ...state, session: cancelGridCellEdit(state.session) }));
  voice.announce(context.labels.cancelled);
}

/** What to say when a write settled. */
function settledMessage(
  labels: EditingLabels,
  origin: GridCellWriteOrigin,
  names: { readonly column: string; readonly row: string },
  failure: GridCellFailure | null,
): string {
  const { column, row } = names;
  if (failure === null) {
    if (origin === "undo") return labels.undone(column, row);
    if (origin === "redo") return labels.redone(column, row);
    return labels.saved(column, row);
  }
  switch (failure.kind) {
    case "rejected":
      return labels.rejected(column, row, refusalReason(failure, labels.refusals));
    case "conflict":
      return labels.conflict(column, row);
    case "unavailable":
      return labels.unavailable(column, row);
  }
}

/** The state after a write's answer: the cell settled, the row flashing, and the history told. */
function afterAnswer(state: GridEditingState, commandId: string, result: GridCommandResult | null): GridEditingState {
  const settled = settleGridCellWrite(state.writes, commandId, result);
  const move = state.moves.get(commandId);
  const next = withGridHistoryMove({ ...state, writes: settled.state }, commandId, null);
  const outcome = settled.outcome;
  if (outcome === null) return next;
  const tone = outcome.kind === "applied" ? "saved" : "error";
  const flashed = withGridEditFlash(next, outcome.write.cell.rowId, { tone, commandId });
  if (outcome.kind === "applied") return flashed;
  // A refused edit never happened, so there is nothing to undo; a refused undo or redo goes back where it was.
  const history =
    move === undefined
      ? dropGridCellChange(flashed.history, commandId)
      : revertGridCellHistoryMove(flashed.history, move.move, move.changeId);
  return { ...flashed, history };
}

/** The consumer's answer to a write: the port's result (`null` when the call failed), or applied for local rows. */
async function answerOf(context: DataTableEditingContext, command: GridCellEditCommand): Promise<GridCommandResult | null> {
  if (context.port !== null) return executeGridCommand(context.port, command);
  try {
    context.onCellEdit?.({
      rowId: command.rowId,
      columnId: command.columnId,
      value: command.value,
      previous: command.previous,
      origin: command.origin,
    });
  } catch {
    return null;
  }
  return { kind: "applied", commandId: command.commandId };
}

/** A write to send: an edit of its own, or an undo or redo of a history step. */
export type DataTableCellWriteRequest = {
  readonly cell: GridEditCell;
  readonly previous: GridEditValue;
  readonly value: GridEditValue;
} & ({ readonly origin: "edit" } | { readonly origin: "undo" | "redo"; readonly change: GridCellChange });

/** The state with `write` shown at once as `commandId`: an edit becomes a history step, an undo or redo is tracked. */
function beginWrite(
  context: DataTableEditingContext,
  state: GridEditingState,
  commandId: string,
  write: DataTableCellWriteRequest,
): GridEditingState {
  const { cell, previous, value, origin } = write;
  const begun: GridEditingState = {
    ...withGridEditFlash(state, cell.rowId, null),
    writes: beginGridCellWrite(state.writes, { commandId, cell, previous, value, origin }),
  };
  if (write.origin !== "edit") return withGridHistoryMove(begun, commandId, { move: write.origin, changeId: write.change.id });
  if (!context.history) return begun;
  return { ...begun, history: recordGridCellChange(begun.history, { id: commandId, cell, before: previous, after: value }) };
}

/**
 * Writes `value` over `previous` in `cell`: shown at once, sent as a command, and settled when it answers. A port's
 * applied edit is also told to `onCellEdit`, so a consumer that mirrors the rows can follow.
 */
export async function writeCell(
  context: DataTableEditingContext,
  voice: DataTableEditingVoice,
  write: DataTableCellWriteRequest,
): Promise<void> {
  const commandId = context.newCommandId();
  const command = gridCellEditCommand(commandId, write);
  context.store.update((state: GridEditingState): GridEditingState => beginWrite(context, state, commandId, write));
  const result = await answerOf(context, command);
  if (context.port !== null && result?.kind === "applied") {
    context.onCellEdit?.({
      rowId: command.rowId,
      columnId: command.columnId,
      value: command.value,
      previous: command.previous,
      origin: command.origin,
    });
  }
  const { outcome } = settleGridCellWrite(context.store.get().writes, commandId, result);
  context.store.update((state: GridEditingState): GridEditingState => afterAnswer(state, commandId, result));
  if (outcome === null) return;
  const failure = outcome.kind === "failed" ? outcome.failure : null;
  voice.announce(settledMessage(context.labels, write.origin, voice.names(write.cell), failure));
  globalThis.setTimeout((): void => {
    context.store.update((state: GridEditingState): GridEditingState => endGridEditFlash(state, write.cell.rowId, commandId));
  }, EDIT_FLASH_MS);
}

/**
 * Commits the open editor with `check`: a refused draft stays open with its problem; a changed value is written. With no
 * editor open it does nothing (`"idle"`): a browser may fire blur as the editor goes, after Enter committed it.
 */
export function commitCellEditor(
  context: DataTableEditingContext,
  voice: DataTableEditingVoice,
  check: GridCellEditCheck,
): "invalid" | "closed" | "idle" {
  if (context.store.get().session.status === "idle") return "idle";
  const step = commitGridCellEdit(context.store.get().session, check);
  context.store.update((state: GridEditingState): GridEditingState => ({ ...state, session: step.session }));
  if (step.session.status === "invalid") return "invalid";
  if (step.effect.kind === "write") {
    void writeCell(context, voice, {
      cell: step.effect.cell,
      previous: step.effect.previous,
      value: step.effect.value,
      origin: "edit",
    });
  }
  return "closed";
}

/** Undoes the last edit, or says there is none. */
export function undoCellEdit(context: DataTableEditingContext, voice: DataTableEditingVoice): void {
  const taken = undoGridCellChange(context.store.get().history);
  if (taken === null) {
    voice.announce(context.labels.nothingToUndo);
    return;
  }
  context.store.update((state: GridEditingState): GridEditingState => ({ ...state, history: taken.history }));
  const { change } = taken;
  void writeCell(context, voice, { cell: change.cell, previous: change.after, value: change.before, origin: "undo", change });
}

/** Redoes the last undone edit, or says there is none. */
export function redoCellEdit(context: DataTableEditingContext, voice: DataTableEditingVoice): void {
  const taken = redoGridCellChange(context.store.get().history);
  if (taken === null) {
    voice.announce(context.labels.nothingToRedo);
    return;
  }
  context.store.update((state: GridEditingState): GridEditingState => ({ ...state, history: taken.history }));
  const { change } = taken;
  void writeCell(context, voice, { cell: change.cell, previous: change.before, value: change.after, origin: "redo", change });
}
