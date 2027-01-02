// The spreadsheet's document: the aggregate that owns the record model, the history and, for a grid a server backs,
// the transactions it has not settled yet. Every change goes through a transaction.
//
// **Local** documents apply a transaction at once and undo it at once. **Server** documents apply it optimistically
// (people see it straight away), send it through the consumer's `GridCommandPort` (Phase 1's write port), as a `GridTransactionCommand`, and settle it when the answer
// comes:
// - applied: it joins the settled model;
// - rejected: it is rolled back, and kept as an issue, so the person's input can be restored, never silently lost;
// - conflict: rolled back too, with the server's values beside the person's, and the consumer chooses (answer 37).
// Undoing a change the server accepted is never a local pretence (spec §5.7): it sends a compensating transaction,
// and an irreversible change refuses to undo. Undo and redo wait while any transaction is in flight.

import type { GridCallOptions, GridCommandPort } from "../ports/grid-ports";
import { gridRejected, type GridCommandBase, type GridCommandIssue, type GridCommandResult } from "../types/grid-command";
import type { GridCommandContext, GridCommandError, GridModelChange } from "./command-handlers";
import type { GridTransaction } from "./commands";
import {
  createGridHistory,
  dropGridHistoryEntry,
  recordGridHistory,
  redoGridHistory,
  revertGridHistoryMove,
  undoGridHistory,
  type GridHistory,
} from "./history";
import { createGridModelDraft, gridCellValue, type GridCellValue, type GridRecordModel } from "./record-model";
import { applyGridTransaction, type GridTransactionRefused } from "./transaction";

/** Whether a document's changes stay in memory or go to a server. */
export type GridSyncMode = "local" | "server";

/** One cell the server and the person disagree about. */
export interface GridConflict {
  readonly rowId: string;
  readonly columnId: string;
  readonly local: GridCellValue;
  readonly server: GridCellValue;
}

/**
 * A transaction as the grid's write port carries it: one command, whose id is the transaction's. The consumer
 * implements `GridCommandPort<GridTransactionCommand>` and answers with Phase 1's `GridCommandResult`; a conflict's
 * `cells` give the server's values. `changes` are what the transaction did to the sheet, as the sheet worked them
 * out: each cell's value before and after, and each row it added or took away. A server that keeps rows, not
 * commands, saves these: a fill or a paste is already its cells' values here.
 */
export interface GridTransactionCommand extends GridCommandBase<"grid-transaction"> {
  readonly transaction: GridTransaction;
  readonly changes: readonly GridModelChange[];
}

/** The command that sends `transaction`, with what it changed (none when the sender did not work that out). */
export function gridTransactionCommand(
  transaction: GridTransaction,
  changes: readonly GridModelChange[] = [],
): GridTransactionCommand {
  return { type: "grid-transaction", commandId: transaction.id, transaction, changes };
}

/** Why a pending transaction exists: a new step, or an undo or redo of one, which a refusal must take back. */
type GridPendingMove = "record" | "undo" | "redo";

/** A transaction sent and not yet folded into the settled model. */
export interface GridPendingTransaction {
  readonly transaction: GridTransaction;
  readonly changes: readonly GridModelChange[];
  readonly status: "pending" | "applied";
  readonly move: GridPendingMove;
  /** The history step it moves: its own for `record` and `redo`, the undone one's for `undo`. */
  readonly entryId: string;
}

/**
 * A transaction the server did not keep, with what the person had typed, so it can be restored or sent again.
 * `depends-on-refused` marks one that no longer applies once an earlier one was rolled back.
 */
export type GridSettlementIssue =
  | {
      readonly kind: "rejected";
      readonly transaction: GridTransaction;
      readonly changes: readonly GridModelChange[];
      readonly reason: string;
      /** The rows or cells the server named, in its words. */
      readonly issues: readonly GridCommandIssue[];
    }
  | {
      readonly kind: "conflict";
      readonly transaction: GridTransaction;
      readonly changes: readonly GridModelChange[];
      /** The cells that differ: the person's value and the server's. */
      readonly conflicts: readonly GridConflict[];
      /** What the server said about the conflict, in its words. */
      readonly issues: readonly GridCommandIssue[];
    };

/** The document. `model` is what people see: `base` (settled) with the pending transactions applied in order. */
export interface GridDocument {
  readonly mode: GridSyncMode;
  readonly base: GridRecordModel;
  readonly model: GridRecordModel;
  readonly pending: readonly GridPendingTransaction[];
  readonly history: GridHistory;
  readonly issues: readonly GridSettlementIssue[];
}

/** A change the document took: the new document, what changed, and the transaction to send (server documents). */
export interface GridDocumentChanged {
  readonly ok: true;
  readonly document: GridDocument;
  readonly changes: readonly GridModelChange[];
  readonly commit: GridTransaction | null;
}

/** Why the document refused: a command refused, nothing to undo or redo, a transaction in flight, or an irreversible step. */
export type GridDocumentRefusal =
  | { readonly ok: false; readonly reason: "refused"; readonly error: GridCommandError; readonly commandIndex: number }
  | { readonly ok: false; readonly reason: "nothing-to-undo" | "nothing-to-redo" | "pending" | "irreversible" };

/** What a change to the document gives. */
export type GridDocumentResult = GridDocumentChanged | GridDocumentRefusal;

/** A new document over a model. */
export function createGridDocument(
  model: GridRecordModel,
  options: { readonly mode: GridSyncMode; readonly historyLimit?: number | undefined },
): GridDocument {
  return { mode: options.mode, base: model, model, pending: [], history: createGridHistory(options.historyLimit), issues: [] };
}

/** The refusal of a transaction that did not apply. */
function refused(result: GridTransactionRefused): GridDocumentRefusal {
  return { ok: false, reason: "refused", error: result.error, commandIndex: result.commandIndex };
}

/** The document after a pending transaction is dropped: its history move taken back, and the issue recorded. */
function withoutPending(document: GridDocument, item: GridPendingTransaction, issue: GridSettlementIssue): GridDocument {
  const history =
    item.move === "record"
      ? dropGridHistoryEntry(document.history, item.entryId)
      : revertGridHistoryMove(document.history, item.move, item.entryId);
  return { ...document, history, issues: [...document.issues, issue] };
}

/**
 * Rebuilds the models from `base`: the settled prefix of `pending` folds into the base, and the rest replays on top.
 * A transaction that no longer applies (it built on one that was rolled back) is dropped as an issue.
 */
function rebuild(
  document: GridDocument,
  base: GridRecordModel,
  pending: readonly GridPendingTransaction[],
  context: GridCommandContext,
): GridDocument {
  let next: GridDocument = document;
  let settled = base;
  let model = base;
  let folding = true;
  const kept: GridPendingTransaction[] = [];
  for (const item of pending) {
    const result = applyGridTransaction(model, item.transaction, context);
    if (!result.ok) {
      next = withoutPending(next, item, {
        kind: "rejected",
        transaction: item.transaction,
        changes: item.changes,
        reason: "depends-on-refused",
        issues: [],
      });
      continue;
    }
    model = result.model;
    folding = folding && item.status === "applied";
    if (folding) {
      settled = model;
    } else {
      kept.push({ ...item, changes: result.changes });
    }
  }
  return { ...next, base: settled, model, pending: kept };
}

/**
 * Applies a transaction. A local document records it at once; a server document applies it optimistically, records it,
 * and returns it as `commit`, for the caller to send through its `GridCommandPort`.
 */
export function executeGridTransaction(
  document: GridDocument,
  transaction: GridTransaction,
  context: GridCommandContext,
): GridDocumentResult {
  const result = applyGridTransaction(document.model, transaction, context);
  if (!result.ok) {
    return refused(result);
  }
  const history = recordGridHistory(document.history, {
    transaction,
    inverse: result.inverse,
    reversibility: result.reversibility,
  });
  if (document.mode === "local") {
    return {
      ok: true,
      document: { ...document, base: result.model, model: result.model, history },
      changes: result.changes,
      commit: null,
    };
  }
  const item: GridPendingTransaction = {
    transaction,
    changes: result.changes,
    status: "pending",
    move: "record",
    entryId: transaction.id,
  };
  return {
    ok: true,
    document: { ...document, model: result.model, history, pending: [...document.pending, item] },
    changes: result.changes,
    commit: transaction,
  };
}

/**
 * Settles a sent transaction with the server's answer. Applied: it joins the settled model once those before it have.
 * Rejected or conflicting: it is rolled back (the models rebuild without it) and kept as an issue with the person's
 * input. An unknown id changes nothing.
 */
export function settleGridTransaction(
  document: GridDocument,
  transactionId: string,
  result: GridCommandResult,
  context: GridCommandContext,
): GridDocument {
  const item = document.pending.find((candidate) => candidate.transaction.id === transactionId);
  if (item === undefined) {
    return document;
  }
  if (result.kind === "applied") {
    const pending = document.pending.map((candidate): GridPendingTransaction =>
      candidate === item ? { ...candidate, status: "applied" } : candidate,
    );
    return rebuild(document, document.base, pending, context);
  }
  const issue: GridSettlementIssue =
    result.kind === "rejected"
      ? { kind: "rejected", transaction: item.transaction, changes: item.changes, reason: result.reason, issues: result.issues }
      : {
          kind: "conflict",
          transaction: item.transaction,
          changes: item.changes,
          conflicts: result.cells.map((cell): GridConflict => ({
            ...cell,
            local: gridCellValue(document.model, cell.rowId, cell.columnId),
          })),
          issues: result.conflicts,
        };
  return rebuild(
    withoutPending(document, item, issue),
    document.base,
    document.pending.filter((candidate) => candidate !== item),
    context,
  );
}

/**
 * Sends a transaction through the write port, as a `GridTransactionCommand` carrying `changes`, what it did to the
 * sheet. A port that throws (the network is down, the request was aborted) is read as a rejection, `unreachable`, so
 * the change is rolled back and kept, never lost.
 */
export async function commitGridTransaction(
  port: GridCommandPort<GridTransactionCommand>,
  transaction: GridTransaction,
  options: GridCallOptions = {},
  changes: readonly GridModelChange[] = [],
): Promise<GridCommandResult> {
  try {
    return await port.execute(gridTransactionCommand(transaction, changes), options);
  } catch {
    return gridRejected(transaction.id, "unreachable");
  }
}

/**
 * Undo. A local document applies the inverse at once. A server document sends a compensating transaction (the inverse,
 * with a new id, naming what it compensates) and refuses an irreversible step, or any undo while a transaction is in
 * flight. `transactionId` is the id the compensation is sent with.
 */
export function undoGridDocument(document: GridDocument, context: GridCommandContext, transactionId: string): GridDocumentResult {
  if (document.mode === "server" && document.pending.length > 0) {
    return { ok: false, reason: "pending" };
  }
  const taken = undoGridHistory(document.history);
  if (taken === null) {
    return { ok: false, reason: "nothing-to-undo" };
  }
  const { entry } = taken;
  if (document.mode === "server" && entry.reversibility === "irreversible") {
    return { ok: false, reason: "irreversible" };
  }
  const compensation: GridTransaction =
    document.mode === "local"
      ? entry.inverse
      : { ...entry.inverse, id: transactionId, origin: "undo", compensates: entry.transaction.id };
  const result = applyGridTransaction(document.model, compensation, context);
  if (!result.ok) {
    return refused(result);
  }
  if (document.mode === "local") {
    return {
      ok: true,
      document: { ...document, base: result.model, model: result.model, history: taken.history },
      changes: result.changes,
      commit: null,
    };
  }
  const item: GridPendingTransaction = {
    transaction: compensation,
    changes: result.changes,
    status: "pending",
    move: "undo",
    entryId: entry.transaction.id,
  };
  return {
    ok: true,
    document: { ...document, model: result.model, history: taken.history, pending: [item] },
    changes: result.changes,
    commit: compensation,
  };
}

/**
 * Redo. A local document applies the step again at once. A server document sends it again as a new transaction with
 * `transactionId`, which becomes the step's transaction; it waits while a transaction is in flight.
 */
export function redoGridDocument(document: GridDocument, context: GridCommandContext, transactionId: string): GridDocumentResult {
  if (document.mode === "server" && document.pending.length > 0) {
    return { ok: false, reason: "pending" };
  }
  const taken = redoGridHistory(document.history);
  if (taken === null) {
    return { ok: false, reason: "nothing-to-redo" };
  }
  const next = taken.entry;
  const transaction: GridTransaction =
    document.mode === "local"
      ? next.transaction
      : { ...next.transaction, id: transactionId, origin: "redo", compensates: next.transaction.id };
  const result = applyGridTransaction(document.model, transaction, context);
  if (!result.ok) {
    return refused(result);
  }
  // The step comes back as the transaction that redid it, with its fresh inverse.
  const replacement = { transaction, inverse: result.inverse, reversibility: result.reversibility };
  const history: GridHistory = { ...taken.history, past: [...taken.history.past.slice(0, -1), replacement] };
  if (document.mode === "local") {
    return {
      ok: true,
      document: { ...document, base: result.model, model: result.model, history },
      changes: result.changes,
      commit: null,
    };
  }
  const item: GridPendingTransaction = {
    transaction,
    changes: result.changes,
    status: "pending",
    move: "redo",
    entryId: transaction.id,
  };
  return {
    ok: true,
    document: { ...document, model: result.model, history, pending: [item] },
    changes: result.changes,
    commit: transaction,
  };
}

/** The document without one issue, and the issue, found by its transaction's id. */
function takeIssue(
  document: GridDocument,
  transactionId: string,
): { readonly issue: GridSettlementIssue; readonly document: GridDocument } | null {
  const issue = document.issues.find((candidate) => candidate.transaction.id === transactionId);
  if (issue === undefined) {
    return null;
  }
  return { issue, document: { ...document, issues: document.issues.filter((candidate) => candidate !== issue) } };
}

/**
 * Sends a refused transaction again with the person's values, as a new transaction (`transactionId`) that supersedes
 * it: "try again" after a rejection, "keep mine" after a conflict. `null` when there is no such issue.
 */
export function retryGridIssue(
  document: GridDocument,
  issueTransactionId: string,
  context: GridCommandContext,
  transactionId: string,
): GridDocumentResult | null {
  const taken = takeIssue(document, issueTransactionId);
  if (taken === null) {
    return null;
  }
  return executeGridTransaction(
    taken.document,
    { ...taken.issue.transaction, id: transactionId, supersedes: issueTransactionId },
    context,
  );
}

/**
 * "Keep theirs" after a conflict: the server's values become the settled ones (not an undoable step: nothing of the
 * person's is applied), the pending transactions replay over them, and the issue goes. Cells whose row or column has
 * gone are skipped. `null` when there is no such conflict.
 */
export function acceptGridServerValues(
  document: GridDocument,
  issueTransactionId: string,
  context: GridCommandContext,
): GridDocument | null {
  const taken = takeIssue(document, issueTransactionId);
  if (taken === null || taken.issue.kind !== "conflict") {
    return null;
  }
  const columns = new Set(document.base.columnIds);
  const cells = taken.issue.conflicts
    .filter((conflict) => document.base.records.has(conflict.rowId) && columns.has(conflict.columnId))
    .map((conflict) => ({ rowId: conflict.rowId, columnId: conflict.columnId, value: conflict.server }));
  const draft = createGridModelDraft(document.base);
  for (const cell of cells) {
    draft.setValue(cell.rowId, cell.columnId, cell.value);
  }
  return rebuild(taken.document, draft.finish(), taken.document.pending, context);
}

/** The document without an issue: the person decided to let their input go. */
export function dismissGridIssue(document: GridDocument, issueTransactionId: string): GridDocument {
  return takeIssue(document, issueTransactionId)?.document ?? document;
}

/** Where a cell or a row stands with the server, for its save mark. */
export type GridSaveState = "saving" | "failed" | "conflict";

/** The save marks of a document, for the cells and rows that have one. */
export interface GridSaveIndex {
  readonly cell: (rowId: string, columnId: string) => GridSaveState | null;
  readonly row: (rowId: string) => GridSaveState | null;
}

/** The marks of every cell and row with a pending transaction or an issue. A later state of a cell replaces an earlier one. */
export function createGridSaveIndex(document: GridDocument): GridSaveIndex {
  const cells = new Map<string, GridSaveState>();
  const rows = new Map<string, GridSaveState>();
  const mark = (changes: readonly GridModelChange[], state: GridSaveState): void => {
    for (const change of changes) {
      if (change.kind === "cell") {
        cells.set(`${change.rowId}\u0000${change.columnId}`, state);
      }
      rows.set(change.rowId, state);
    }
  };
  for (const issue of document.issues) {
    mark(issue.changes, issue.kind === "conflict" ? "conflict" : "failed");
  }
  for (const item of document.pending) {
    mark(item.changes, "saving");
  }
  return {
    cell: (rowId, columnId) => cells.get(`${rowId}\u0000${columnId}`) ?? null,
    row: (rowId) => rows.get(rowId) ?? null,
  };
}
