// The DataTable's record commands (CQRS write side, ADR-0034; spec §5.8). Creating, duplicating, deleting (for good
// or softly), restoring and moving rows, row actions and bulk actions are explicit typed objects sent to a
// `GridCommandPort`; the handler answers applied, rejected or conflict, and the grid reads the rows again through its
// read port. A command never carries the read model.
//
// A bulk command's target is the selection scope, never the loaded rows standing in for everything (audit D1): picked
// ids, or every row the query matches (its filter and search, with its key) minus the excluded ids, with the count the
// person confirmed. The targets extend the selection-scope domain's `GridBulkTarget`, which names everything matching
// by its query key only; a record command also carries the filter and the search, so a server can find the rows.

import type { GridFilterGroup } from "@repo/contracts";
import { z } from "zod";

import type { GridBulkTarget } from "../selection/selection-scope";
import type { GridCommandBase } from "../types/grid-command";
import { gridErr, gridOk, type GridResult } from "../types/grid-result";

/** Rows named one by one: the domain's target for picked rows. */
export type GridRowsTarget = Extract<GridBulkTarget, { readonly kind: "rows" }>;

/**
 * Every row a query matches, except `excludedRowIds`. `count` is how many rows that is, the exclusions taken off: the
 * number the person confirmed, or `null` when the server does not count.
 */
export interface GridAllMatchingTarget extends Extract<GridBulkTarget, { readonly kind: "all-matching" }> {
  readonly filter: GridFilterGroup | null;
  readonly search: string;
}

/** What a bulk command acts on. */
export type GridRecordTarget = GridRowsTarget | GridAllMatchingTarget;

/** Ids as a set in their first order, so a row is never acted on twice. */
function distinct(ids: readonly string[]): readonly string[] {
  return [...new Set(ids)];
}

/** Picked rows as a target, each id once. */
export function gridRowsTarget(rowIds: readonly string[]): GridRowsTarget {
  return { kind: "rows", rowIds: distinct(rowIds) };
}

const CountSchema = z.number().int().nonnegative().nullable();

/** Why a target could not be made. */
export interface GridTargetError {
  readonly code: "invalid-count";
  readonly message: string;
}

/** Every matching row as a target, or an error for a count that is not a whole number of rows. */
export function gridAllMatchingTarget(
  scope: Omit<GridAllMatchingTarget, "kind">,
): GridResult<GridAllMatchingTarget, GridTargetError> {
  const count = CountSchema.safeParse(scope.count);
  if (!count.success) return gridErr({ code: "invalid-count", message: "A count of rows is a whole number, 0 or more." });
  return gridOk({ ...scope, kind: "all-matching", excludedRowIds: distinct(scope.excludedRowIds), count: count.data });
}

/** How many rows a target names: its ids, or the confirmed count (`null` when not counted). */
export function gridTargetCount(target: GridRecordTarget): number | null {
  return target.kind === "rows" ? target.rowIds.length : target.count;
}

/** Add a row, from a draft the person filled in; `afterRowId` places it (`null`: at the top). */
export interface GridRowCreateCommand<TRow> extends GridCommandBase<"row.create"> {
  readonly draftId: string;
  readonly row: TRow;
  readonly afterRowId: string | null;
}

/** Copy rows. */
export interface GridRowDuplicateCommand extends GridCommandBase<"row.duplicate"> {
  readonly target: GridRecordTarget;
}

/** Delete rows: `soft` marks them deleted and they can be restored; `hard` removes them. */
export interface GridRowDeleteCommand extends GridCommandBase<"row.delete"> {
  readonly target: GridRecordTarget;
  readonly mode: "soft" | "hard";
}

/** Bring back softly deleted rows. */
export interface GridRowRestoreCommand extends GridCommandBase<"row.restore"> {
  readonly target: GridRecordTarget;
}

/** Move a row before another (`null`: to the end), for a manual order. */
export interface GridRowMoveCommand extends GridCommandBase<"row.move"> {
  readonly rowId: string;
  readonly beforeRowId: string | null;
}

/** Run a consumer's action on one row. */
export interface GridRowActionCommand extends GridCommandBase<"row.action"> {
  readonly actionId: string;
  readonly rowId: string;
}

/** Run a consumer's action on a selection scope. */
export interface GridBulkActionCommand extends GridCommandBase<"row.bulk-action"> {
  readonly actionId: string;
  readonly target: GridRecordTarget;
}

/** Every record command a DataTable sends. */
export type GridRecordCommand<TRow> =
  | GridRowCreateCommand<TRow>
  | GridRowDuplicateCommand
  | GridRowDeleteCommand
  | GridRowRestoreCommand
  | GridRowMoveCommand
  | GridRowActionCommand
  | GridBulkActionCommand;

/** The record commands' type names. */
export const GRID_RECORD_COMMAND_TYPES = [
  "row.create",
  "row.duplicate",
  "row.delete",
  "row.restore",
  "row.move",
  "row.action",
  "row.bulk-action",
] satisfies readonly GridRecordCommand<null>["type"][];

/** Whether a command acts on every matching row, so the person must confirm the count first (answer 56). */
export function gridCommandNeedsConfirmation<TRow>(command: GridRecordCommand<TRow>): boolean {
  switch (command.type) {
    case "row.duplicate":
    case "row.delete":
    case "row.restore":
    case "row.bulk-action":
      return command.target.kind === "all-matching";
    case "row.create":
    case "row.move":
    case "row.action":
      return false;
  }
}
