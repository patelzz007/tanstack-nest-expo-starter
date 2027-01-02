"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A row's commands (spec §5.8 "row duplication", "row deletion", "soft deletion", "restoration"): a menu at the row's
// end with Duplicate and Delete, or Restore for a row deleted softly. Deleting for good asks first. Each choice is a
// record command sent to the consumer's `GridCommandPort`: while it is in flight the row is busy (`aria-busy`) and its
// menu waits; applied, the grid says so and reads its rows again; refused, in conflict or failed, the reason stays on
// the row until dismissed, and the menu can try again.

import {
  type GridCommandPort,
  gridRowsTarget,
  type GridRowDeleteCommand,
  type GridRowDuplicateCommand,
  type GridRowRestoreCommand,
} from "@repo/ui-kit-logic";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/dropdown-menu";
import { Spinner } from "@repo/ui/components/spinner";
import { executeGridCommand, gridCommandFailure } from "@repo/ui/internal/data-grid/features/draft-rows/command-call";
import type { RowCommandsLabels } from "@repo/ui/internal/data-grid/features/draft-rows/row-commands-labels";
import {
  type GridRowCommand,
  type GridRowCommandsState,
  undoAfter,
  withRowCommandStatus,
} from "@repo/ui/internal/data-grid/features/draft-rows/row-commands-state";
import { type GridRuntime, useGridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Row, RowData } from "@tanstack/react-table";
import { EllipsisIcon, XIcon } from "lucide-react";
import * as React from "react";

import { DataTableRowProps } from "../data-table-row-props";
import type { GridRowPredicate } from "../row-label";
import { type GridTableStore, useGridTableStore } from "../table-store";

/** What every part of the row commands of one table shares. */
export interface DataTableRowCommandsContext {
  readonly store: GridTableStore<GridRowCommandsState>;
  readonly port: GridCommandPort<GridRowDuplicateCommand | GridRowDeleteCommand | GridRowRestoreCommand>;
  readonly deleteMode: "soft" | "hard";
  readonly duplicate: boolean;
  readonly isDeleted: GridRowPredicate;
  readonly newCommandId: () => string;
  readonly labels: RowCommandsLabels;
}

/** What to announce after `command` applied to the row `label`; a soft delete's notice speaks for itself. */
function appliedMessage(command: GridRowCommand, label: string, labels: RowCommandsLabels): string | null {
  switch (command.type) {
    case "row.duplicate":
      return labels.duplicated(label);
    case "row.delete":
      return command.mode === "soft" ? null : labels.deleted(label);
    case "row.restore":
      return labels.restored(label);
  }
}

/** Sends `command` for row `rowId`, keeping the row busy until it ends and its failure on the row after. */
export async function runRowCommand(
  context: DataTableRowCommandsContext,
  runtime: GridRuntime,
  rowId: string,
  label: string,
  command: GridRowCommand,
): Promise<void> {
  const { store, port, labels } = context;
  store.update((state: GridRowCommandsState) => withRowCommandStatus(state, rowId, { kind: "pending" }));
  const error = gridCommandFailure(await executeGridCommand(port, command), labels);
  if (error !== null) {
    store.update((state: GridRowCommandsState) => withRowCommandStatus(state, rowId, { kind: "failed", message: error }));
    return;
  }
  store.update((state: GridRowCommandsState) => ({
    ...withRowCommandStatus(state, rowId, null),
    undo: undoAfter(state.undo, command, rowId, label),
  }));
  const message = appliedMessage(command, label, labels);
  if (message !== null) runtime.announce(message);
  runtime.data.retry();
}

/** The props of `DataTableRowActions`. */
export interface DataTableRowActionsProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly context: DataTableRowCommandsContext;
  /** The row's name. */
  readonly label: string;
}

/** A row's command menu, its confirmation and its last failure. */
export function DataTableRowActions<TData extends RowData>(props: DataTableRowActionsProps<TData>): React.JSX.Element {
  const { row, context, label } = props;
  const { store, labels, newCommandId } = context;
  const runtime = useGridRuntime();
  const status = useGridTableStore(store).rows.get(row.id);
  const pending = status?.kind === "pending";
  const [confirming, setConfirming] = React.useState(false);
  const target = gridRowsTarget([row.id]);

  /** Sends one of this row's commands. */
  const run = (command: GridRowCommand): void => void runRowCommand(context, runtime, row.id, label, command);
  /** Deletes the row in the grid's mode. */
  const remove = (): void => run({ type: "row.delete", commandId: newCommandId(), target, mode: context.deleteMode });

  return (
    <div className="flex items-center justify-end gap-1" data-slot="data-table-row-actions">
      {status?.kind === "failed" ? (
        <>
          <span role="alert" className="max-w-48 text-xs whitespace-normal text-destructive">
            {status.message}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={labels.dismiss}
            onClick={(): void => store.update((state: GridRowCommandsState) => withRowCommandStatus(state, row.id, null))}
          >
            <XIcon aria-hidden />
          </Button>
        </>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" aria-label={labels.menu(label)} />}>
          {pending ? <Spinner aria-hidden className="size-3.5" /> : <EllipsisIcon aria-hidden />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {context.duplicate ? (
            <DropdownMenuItem
              disabled={pending}
              onClick={(): void => run({ type: "row.duplicate", commandId: newCommandId(), target })}
            >
              {labels.duplicate}
            </DropdownMenuItem>
          ) : null}
          {context.isDeleted(row) ? (
            <DropdownMenuItem
              disabled={pending}
              onClick={(): void => run({ type: "row.restore", commandId: newCommandId(), target })}
            >
              {labels.restore}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              variant="destructive"
              disabled={pending}
              onClick={(): void => (context.deleteMode === "hard" ? setConfirming(true) : remove())}
            >
              {labels.delete}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {context.deleteMode === "hard" ? (
        <AlertDialog open={confirming} onOpenChange={setConfirming}>
          <AlertDialogContent size="sm" severity="critical">
            <AlertDialogTitle>{labels.confirmTitle(label)}</AlertDialogTitle>
            <AlertDialogDescription>{labels.confirmDescription}</AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel>{labels.cancel}</AlertDialogCancel>
              <AlertDialogAction
                severity="critical"
                onClick={(): void => {
                  setConfirming(false);
                  remove();
                }}
              >
                {labels.confirmDelete}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}

/** The props of `DataTableRowCommandState`. */
export type DataTableRowCommandStateProps = React.ComponentPropsWithRef<"tr"> & {
  readonly store: GridTableStore<GridRowCommandsState>;
  readonly rowId: string;
  readonly children: React.ReactElement;
};

/** Marks a row busy while one of its commands is in flight. */
export function DataTableRowCommandState({
  store,
  rowId,
  children,
  ...props
}: DataTableRowCommandStateProps): React.ReactElement {
  const pending = useGridTableStore(store).rows.get(rowId)?.kind === "pending";
  return (
    <DataTableRowProps
      {...props}
      aria-busy={pending || undefined}
      data-busy={pending ? "true" : undefined}
      className={pending ? "opacity-60 motion-safe:transition-opacity" : undefined}
    >
      {children}
    </DataTableRowProps>
  );
}
