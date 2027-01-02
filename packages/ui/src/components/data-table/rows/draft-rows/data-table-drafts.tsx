"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): the grid's parts read TanStack's table, which changes in
// place, so a memoised read of it would go stale.

// New rows before they are saved (spec §5.8 "draft rows", "row creation"). "Add row" in the toolbar starts a draft;
// the drafts sit above the table, newest first, each a labelled group marked `data-status="draft"` with the
// consumer's editor, Save and Discard. Save sends a `GridRowCreateCommand`: while it is pending the draft is busy;
// applied, the draft goes, the grid says so and reads its rows again; refused, in conflict or failed, the draft stays
// with the reason, so nothing typed is lost. Starting a draft moves focus to its first field; saving or discarding it
// moves focus back to "Add row".

import type { GridCommandPort, GridRowCreateCommand } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { executeGridCommand, gridCommandFailure } from "@repo/ui/internal/data-grid/features/draft-rows/command-call";
import type { DraftRowsLabels } from "@repo/ui/internal/data-grid/features/draft-rows/draft-rows-labels";
import {
  type GridDraft,
  type GridDraftsState,
  withDraft,
  withNewDraft,
  withoutDraft,
} from "@repo/ui/internal/data-grid/features/draft-rows/draft-rows-state";
import type { GridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import { PlusIcon } from "lucide-react";
import * as React from "react";

import { type GridTableStore, useGridTableStore } from "../table-store";

/** What every part of the draft rows of one table shares. */
export interface DataTableDraftsContext<TRow> {
  readonly store: GridTableStore<GridDraftsState<TRow>>;
  readonly port: GridCommandPort<GridRowCreateCommand<TRow>>;
  readonly createDraft: () => TRow;
  readonly renderEditor: (draft: TRow, change: (next: TRow) => void) => React.ReactNode;
  readonly newCommandId: () => string;
  readonly labels: DraftRowsLabels;
  readonly runtime: GridRuntime;
}

/** The id of the grid's "Add row" button. */
function addRowIdOf(runtime: GridRuntime): string {
  return `${runtime.id}-add-row`;
}

/** Moves focus to the grid's "Add row" button. */
function focusAddRow(document: Document, runtime: GridRuntime): void {
  document.getElementById(addRowIdOf(runtime))?.focus();
}

/** The toolbar button that starts a new row. */
export function DataTableAddRow<TRow>({ context }: { readonly context: DataTableDraftsContext<TRow> }): React.JSX.Element {
  const { store, createDraft, labels, runtime } = context;
  return (
    <Button
      variant="outline"
      size="sm"
      id={addRowIdOf(runtime)}
      data-slot="data-table-add-row"
      onClick={(): void => store.update((state: GridDraftsState<TRow>) => withNewDraft(state, createDraft()))}
    >
      <PlusIcon aria-hidden />
      {labels.add}
    </Button>
  );
}

/** One draft: its editor, its error, Save and Discard. */
function DataTableDraft<TRow>({
  draft,
  context,
}: {
  readonly draft: GridDraft<TRow>;
  readonly context: DataTableDraftsContext<TRow>;
}): React.JSX.Element {
  const { store, port, renderEditor, newCommandId, labels, runtime } = context;
  const ref = React.useRef<HTMLDivElement>(null);
  const name = labels.draft(draft.number);

  // A draft is only ever started by the person, so its first field takes focus when it appears.
  React.useEffect((): void => {
    const group = ref.current;
    (group?.querySelector<HTMLElement>("input, select, textarea") ?? group)?.focus();
  }, []);

  /** Sends the draft as a new row and shows how it ended. */
  const save = async (document: Document): Promise<void> => {
    store.update((state: GridDraftsState<TRow>) =>
      withDraft(state, draft.id, (each) => ({ ...each, saving: true, error: null })),
    );
    const command: GridRowCreateCommand<TRow> = {
      type: "row.create",
      commandId: newCommandId(),
      draftId: draft.id,
      row: draft.row,
      afterRowId: null,
    };
    const error = gridCommandFailure(await executeGridCommand(port, command), labels);
    if (error === null) {
      store.update((state: GridDraftsState<TRow>) => withoutDraft(state, draft.id));
      runtime.announce(labels.saved(draft.number));
      runtime.data.retry();
      focusAddRow(document, runtime);
      return;
    }
    store.update((state: GridDraftsState<TRow>) => withDraft(state, draft.id, (each) => ({ ...each, saving: false, error })));
  };

  /** Throws the draft away. */
  const discard = (document: Document): void => {
    store.update((state: GridDraftsState<TRow>) => withoutDraft(state, draft.id));
    runtime.announce(labels.discarded(draft.number));
    focusAddRow(document, runtime);
  };

  return (
    <div
      ref={ref}
      role="group"
      aria-label={name}
      aria-busy={draft.saving || undefined}
      tabIndex={-1}
      data-slot="data-table-draft"
      data-status="draft"
      className="flex flex-col gap-2 rounded-md border border-dashed bg-muted/30 p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden"
    >
      <p className="text-xs font-medium text-muted-foreground">{name}</p>
      <div className="min-w-0">
        {renderEditor(draft.row, (next: TRow): void =>
          store.update((state: GridDraftsState<TRow>) => withDraft(state, draft.id, (each) => ({ ...each, row: next }))),
        )}
      </div>
      {draft.error === null ? null : (
        <p role="alert" className="text-xs text-destructive">
          {draft.error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          loading={draft.saving}
          focusableWhenDisabled
          onClick={(event: React.MouseEvent<HTMLElement>): void => void save(event.currentTarget.ownerDocument)}
        >
          {labels.save}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={draft.saving}
          onClick={(event: React.MouseEvent<HTMLElement>): void => discard(event.currentTarget.ownerDocument)}
        >
          {labels.discard}
        </Button>
      </div>
    </div>
  );
}

/** The drafts of one table, newest first; nothing when there are none. */
export function DataTableDrafts<TRow>({ context }: { readonly context: DataTableDraftsContext<TRow> }): React.ReactNode {
  const { drafts } = useGridTableStore(context.store);
  if (drafts.length === 0) return null;
  return (
    <section aria-label={context.labels.region} data-slot="data-table-drafts" className="flex flex-col gap-2">
      {drafts.map((draft: GridDraft<TRow>) => (
        <DataTableDraft key={draft.id} draft={draft} context={context} />
      ))}
    </section>
  );
}
