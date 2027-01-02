// Applying a transaction: every command in order on one draft, all or nothing. A multi-cell edit, a paste, a fill or
// an import is one transaction, so it is one step of undo and one request to the server.

import {
  handleGridCommand,
  type GridCommandContext,
  type GridCommandError,
  type GridModelChange,
  type GridReversibility,
} from "./command-handlers";
import { GRID_MAX_TRANSACTION_COMMANDS, type GridCommand, type GridTransaction } from "./commands";
import { createGridModelDraft, type GridRecordModel } from "./record-model";

/** A transaction that applied: the new model, the transaction that undoes it, what changed, and whether a server could take it back. */
export interface GridTransactionApplied {
  readonly ok: true;
  readonly model: GridRecordModel;
  readonly inverse: GridTransaction;
  readonly changes: readonly GridModelChange[];
  readonly reversibility: GridReversibility;
}

/** A transaction that did not apply, and which of its commands refused. The model is unchanged. */
export interface GridTransactionRefused {
  readonly ok: false;
  readonly error: GridCommandError;
  readonly commandIndex: number;
}

/** What applying a transaction gives. */
export type GridTransactionResult = GridTransactionApplied | GridTransactionRefused;

/**
 * Applies a transaction to a model, atomically: when any command refuses, nothing is written and the model it was given
 * is returned to no one. The inverse runs the commands' inverses in reverse order; it is irreversible when the
 * transaction says so or any command is.
 */
export function applyGridTransaction(
  model: GridRecordModel,
  transaction: GridTransaction,
  context: GridCommandContext,
): GridTransactionResult {
  if (transaction.commands.length > GRID_MAX_TRANSACTION_COMMANDS) {
    return { ok: false, error: { code: "too-large", limit: GRID_MAX_TRANSACTION_COMMANDS }, commandIndex: 0 };
  }
  const draft = createGridModelDraft(model);
  const inverses: GridCommand[] = [];
  const changes: GridModelChange[] = [];
  let reversibility: GridReversibility = transaction.irreversible === true ? "irreversible" : "reversible";
  for (const [commandIndex, command] of transaction.commands.entries()) {
    const outcome = handleGridCommand(draft, command, context);
    if (!outcome.ok) {
      return { ok: false, error: outcome.error, commandIndex };
    }
    inverses.unshift(outcome.inverse);
    for (const change of outcome.changes) {
      changes.push(change);
    }
    reversibility = outcome.reversibility === "irreversible" ? "irreversible" : reversibility;
  }
  return {
    ok: true,
    model: draft.finish(),
    inverse: { id: `${transaction.id}:inverse`, origin: transaction.origin, commands: inverses, label: transaction.label },
    changes,
    reversibility,
  };
}
