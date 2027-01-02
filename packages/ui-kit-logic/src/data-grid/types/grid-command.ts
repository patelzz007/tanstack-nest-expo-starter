// The write side of the grid (CQRS, ADR-0034). A command is an explicit typed object: an edit, a transaction, a bulk
// action, an import. A handler answers it with a result, never with the read model: the grid reads the rows again
// through the read port. The concrete commands, transactions and history are the sheet track's (ADR-0046); this file
// holds the base types every command and handler shares.

import type { ApiRefusal } from "@repo/contracts";

/** What every command carries: what it is, and an id that names it once (for history, retries and conflicts). */
export interface GridCommandBase<TType extends string> {
  readonly type: TType;
  readonly commandId: string;
}

/** One problem with one row, or with one cell when `columnId` is set. */
export interface GridCommandIssue {
  readonly rowId: string;
  readonly columnId: string | null;
  readonly message: string;
}

/** The server or the consumer accepted the command. */
export interface GridCommandApplied {
  readonly kind: "applied";
  readonly commandId: string;
}

/** The command was refused, as a whole, for a reason the person can read; `issues` points at rows or cells. */
export interface GridCommandRejected {
  readonly kind: "rejected";
  readonly commandId: string;
  readonly reason: string;
  readonly issues: readonly GridCommandIssue[];
  /** Why, as a code the grid says in its reader's language (`reason` is the server's English); none when unknown. */
  readonly because?: ApiRefusal;
}

/** A value one cell holds: text, a finite number, a boolean, or `null` for an empty cell. */
export type GridCellValue = string | number | boolean | null;

/** A cell someone else changed: the value the server holds now, so the person can keep it or keep theirs. */
export interface GridCommandConflictCell {
  readonly rowId: string;
  readonly columnId: string;
  readonly server: GridCellValue;
}

/**
 * Someone else changed what the command touched. The grid reports it; the consumer chooses (answer 37). `conflicts`
 * says what, for people; `cells` gives the server's values of the cells that differ, empty when the conflict is not
 * about cells.
 */
export interface GridCommandConflict {
  readonly kind: "conflict";
  readonly commandId: string;
  readonly conflicts: readonly GridCommandIssue[];
  readonly cells: readonly GridCommandConflictCell[];
}

/** How a command ended. */
export type GridCommandResult = GridCommandApplied | GridCommandRejected | GridCommandConflict;

/** The command was applied. */
export function gridApplied(commandId: string): GridCommandApplied {
  return { kind: "applied", commandId };
}

/** The command was rejected, with the issues that caused it. */
export function gridRejected(commandId: string, reason: string, issues: readonly GridCommandIssue[] = []): GridCommandRejected {
  return { kind: "rejected", commandId, reason, issues };
}

/** The command met changes made by someone else, with the server's values of the cells that differ. */
export function gridConflict(
  commandId: string,
  conflicts: readonly GridCommandIssue[],
  cells: readonly GridCommandConflictCell[] = [],
): GridCommandConflict {
  return { kind: "conflict", commandId, conflicts, cells };
}
