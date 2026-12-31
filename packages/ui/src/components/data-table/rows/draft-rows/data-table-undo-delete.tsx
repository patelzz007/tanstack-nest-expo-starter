"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): the grid's parts read TanStack's table, which changes in
// place, so a memoised read of it would go stale.

// The notice after a row was deleted softly (spec §5.8 "soft deletion", "restoration"): "Chen deleted." with Undo,
// above the table. Undo sends a `GridRowRestoreCommand` for that row; while it is in flight Undo waits, applied the
// notice goes and the grid reads its rows again, and a failure stays on the notice so Undo can be tried again. The
// notice is a polite status, so a screen reader hears the deletion and that it can be undone.

import { gridRowsTarget, type GridRowRestoreCommand } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { executeGridCommand, gridCommandFailure } from "@repo/ui/internal/data-grid/features/draft-rows/command-call";
import type { GridRowCommandsState, GridUndoDelete } from "@repo/ui/internal/data-grid/features/draft-rows/row-commands-state";
import type { GridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import { Undo2Icon, XIcon } from "lucide-react";
import type * as React from "react";

import { useGridTableStore } from "../table-store";
import type { DataTableRowCommandsContext } from "./data-table-row-actions";

/** Restores the softly deleted row of `undo` and shows how it ended on the notice. */
async function undoDelete(context: DataTableRowCommandsContext, runtime: GridRuntime, undo: GridUndoDelete): Promise<void> {
  const { store, port, labels, newCommandId } = context;
  store.update((state: GridRowCommandsState) => ({ ...state, undo: { ...undo, pending: true, error: null } }));
  const command: GridRowRestoreCommand = { type: "row.restore", commandId: newCommandId(), target: gridRowsTarget([undo.rowId]) };
  const error = gridCommandFailure(await executeGridCommand(port, command), labels);
  store.update((state: GridRowCommandsState) => ({
    ...state,
    undo: error === null ? null : { ...undo, pending: false, error },
  }));
  if (error !== null) return;
  runtime.announce(labels.restored(undo.label));
  runtime.data.retry();
}

/** The Undo notice after a soft delete; nothing when there is nothing to undo. */
export function DataTableUndoDelete({
  context,
  runtime,
}: {
  readonly context: DataTableRowCommandsContext;
  readonly runtime: GridRuntime;
}): React.ReactNode {
  const { store, labels } = context;
  const { undo } = useGridTableStore(store);
  if (undo === null) return null;
  return (
    <div data-slot="data-table-undo-delete" className="flex flex-col gap-1 rounded-md border bg-muted/30 px-3 py-2">
      <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="min-w-0 flex-1">{labels.softDeleted(undo.label)}</span>
        <Button
          variant="outline"
          size="xs"
          loading={undo.pending}
          focusableWhenDisabled
          onClick={(): void => void undoDelete(context, runtime, undo)}
        >
          <Undo2Icon aria-hidden />
          {labels.undo}
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={labels.dismiss}
          disabled={undo.pending}
          onClick={(): void => store.update((state: GridRowCommandsState) => ({ ...state, undo: null }))}
        >
          <XIcon aria-hidden />
        </Button>
      </div>
      {undo.error === null ? null : (
        <p role="alert" className="text-xs text-destructive">
          {undo.error}
        </p>
      )}
    </div>
  );
}
