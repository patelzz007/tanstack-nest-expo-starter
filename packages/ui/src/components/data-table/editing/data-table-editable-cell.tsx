"use client";
"use no memo";
// ADR-0037: this module reads TanStack's row and column objects, which change in place.

// One editable cell of a DataTable (spec §5.7): the column's own renderer, with the value an optimistic write shows
// over the rows', a quiet pencil on hover and focus, and, once opened, the column's editor inset over the cell so
// nothing moves. A refused draft gets an error ring and its reason in a tooltip, tied to the editor with
// `aria-describedby`; a save on its way is a faint pulse; a save that did not stick leaves a mark on the cell with its
// reason. An on/off column draws its switch in place and writes each flip at once. In a mobile card the editor opens
// in the field itself, with Save and Cancel, since a touch keyboard has no Escape.

import type { GridCellEditSession, GridCellFailure, GridEditDraft, GridEditMove, GridEditValue } from "@repo/ui-kit-logic";
import {
  areGridEditValuesEqual,
  gridCellFailure,
  toGridEditValue,
  isSameGridEditCell,
  isGridCellWritePending,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  DataTableCellEditor,
  DataTableInlineCellEditor,
} from "@repo/ui/components/data-table-cells/editors/cell-editor-registry";
import type { DataTableEditSurface } from "@repo/ui/components/data-table-cells/editors/cell-editor-types";
import { useDataTableCellFormat } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { editProblemMessage, type EditingLabels } from "@repo/ui/internal/data-grid/features/editing/editing-labels";
import type { GridEditingState } from "@repo/ui/internal/data-grid/features/editing/editing-state";
import { useGridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridColumnDef, GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import { refusalReason } from "@repo/ui/internal/data-grid/refusals/refusal-reason";
import { cn } from "@repo/ui/lib/utils";
import { type CellContext, type CellData, flexRender, type RowData } from "@tanstack/react-table";
import { CircleAlertIcon, PencilIcon } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { useInDataTableCard } from "../cards/card-surface";
import type { GridRowLabel } from "../rows/row-label";
import { type GridTableStore, useGridTableStore } from "../rows/table-store";
import {
  cancelCellEditor,
  changeCellDraft,
  commitCellEditor,
  type DataTableEditingContext,
  type DataTableEditingVoice,
  openCellEditor,
  writeCell,
} from "./edit-controller";
import { editorKeyHandler, focusCellAfterEdit } from "./edit-focus";
import { editNamesOf, editRowOf, type DataTableEditTarget, editTargetOf, numberSeparatorsOf } from "./edit-target";
import { contextShowing } from "./shown-value";

/** The editor's inset over a table cell, per density, so its text sits where the cell's did (no layout shift). */
const FRAME_PADDING = { compact: "px-2", default: "px-2", spacious: "px-3" } satisfies Record<string, string>;

/**
 * The frame over a table cell: the cell's whole box (the cell is its containing block, `styles/components.css`), on
 * the page's surface, with the focus ring drawn inside it from the tokens; an error ring when the draft is refused.
 * Forced colours keep an outline, which they draw, where the ring's shadow is dropped.
 */
const TABLE_FRAME =
  "absolute inset-0 z-[2] flex items-center gap-1 bg-background text-foreground ring-2 ring-ring ring-inset forced-colors:outline-2 forced-colors:-outline-offset-2 forced-colors:outline-[Highlight] data-[invalid=true]:ring-destructive forced-colors:data-[invalid=true]:outline-[Mark]";

/** The field in a card: in the flow, a box with the same ring. */
const CARD_FRAME =
  "flex min-h-9 items-center gap-1 rounded-md border bg-background px-2 ring-ring focus-within:ring-2 forced-colors:focus-within:outline-2 data-[invalid=true]:border-destructive data-[invalid=true]:ring-destructive/40";

/** What the editable cell shows when the column has no renderer of its own: the value as text. */
function plainText(value: GridEditValue): string {
  const list = ChoiceListSchema.safeParse(value);
  if (list.success) return list.data.join(", ");
  return value === null ? "" : String(value);
}

const ChoiceListSchema = z.array(z.string()).readonly();

/** What a cell whose save did not stick says about it. */
function failureMessage(
  labels: EditingLabels,
  failure: GridCellFailure,
  names: { readonly column: string; readonly row: string },
): string {
  switch (failure.kind) {
    case "rejected":
      return labels.rejected(names.column, names.row, refusalReason(failure, labels.refusals));
    case "conflict":
      return labels.conflict(names.column, names.row);
    case "unavailable":
      return labels.unavailable(names.column, names.row);
  }
}

/** The props of `DataTableEditableCell`. */
export interface DataTableEditableCellProps<TData extends RowData> {
  readonly context: CellContext<GridTableFeatures, TData, CellData>;
  /** The column's own renderer. */
  readonly render: GridColumnDef<TData>["cell"];
  readonly editing: DataTableEditingContext;
  readonly rowLabel: GridRowLabel;
}

/** The open editor of a cell, in its frame, with the reason a draft is refused. */
function CellEditorFrame<TData extends RowData>(props: {
  readonly target: DataTableEditTarget<TData>;
  /** The open edit, on this cell. */
  readonly session: Exclude<GridCellEditSession, { readonly status: "idle" }>;
  readonly seeded: boolean;
  readonly surface: DataTableEditSurface;
  readonly editing: DataTableEditingContext;
  readonly voice: DataTableEditingVoice;
  readonly label: string;
  /** Asks for focus to go back to the cell (and on, as `move` says) once the editor is gone. */
  readonly returnFocus: (move: GridEditMove | null) => void;
}): React.JSX.Element {
  const { target, session, seeded, surface, editing, voice, label, returnFocus } = props;
  const { labels } = editing;
  const messageId = React.useId();
  const density = useGridRuntime().state.density;
  const frameElement = React.useRef<HTMLDivElement | null>(null);
  const problem = session.status === "invalid" ? editProblemMessage(session.problem, labels.problem) : null;
  /** Commits; focus goes back to the cell (and moves) unless it already left for somewhere else (`refocus` false). */
  const commit = (move: GridEditMove | null, draft?: GridEditDraft, refocus = true): void => {
    if (draft !== undefined) changeCellDraft(editing, draft, target.check);
    const result = commitCellEditor(editing, voice, target.check);
    if (!refocus) return;
    // A refused draft keeps the editor, and focus goes back into it (from a card's Save) to put it right.
    if (result === "invalid") frameElement.current?.querySelector<HTMLElement>("input, button")?.focus();
    if (result === "closed") returnFocus(move);
  };
  const cancel = (): void => {
    cancelCellEditor(editing, voice);
    returnFocus(null);
  };
  const editor = (
    <DataTableCellEditor
      spec={target.spec}
      draft={session.draft}
      onDraft={(draft: GridEditDraft): void => changeCellDraft(editing, draft, target.check)}
      onCommit={commit}
      onCancel={cancel}
      onKeyDown={(event: React.KeyboardEvent<HTMLElement>): void => editorKeyHandler(surface, commit, cancel)(event)}
      label={label}
      invalid={problem !== null}
      describedBy={problem === null ? undefined : messageId}
      density={density}
      surface={surface}
      align={target.align}
      seeded={seeded}
      emptyLabel={labels.empty}
      row={editRowOf(target.row)}
    />
  );
  /**
   * A text box commits when focus leaves it for somewhere else in the page (a click away), as a spreadsheet does; not
   * when the window loses focus. A picker commits on its pick instead, since its list takes focus away while open.
   */
  const onBlur = (): void => {
    if (surface === "table" && target.behaviour.typeToEdit && document.hasFocus()) commit(null, undefined, false);
  };
  const frame = (
    <div
      ref={frameElement}
      data-slot="data-table-cell-editor"
      data-invalid={problem !== null}
      className={surface === "table" ? cn(TABLE_FRAME, FRAME_PADDING[density]) : CARD_FRAME}
      onBlur={onBlur}
    >
      {editor}
      {problem === null || surface === "card" ? null : (
        <span id={messageId} className="sr-only">
          {problem}
        </span>
      )}
    </div>
  );
  if (surface === "table") {
    // Over a table the reason floats below the cell, so the rows stay where they are.
    return (
      <Tooltip open={problem !== null}>
        <TooltipTrigger render={frame} />
        {problem === null ? null : (
          <TooltipContent side="bottom" aria-hidden="true">
            {problem}
          </TooltipContent>
        )}
      </Tooltip>
    );
  }
  // In a card the reason sits under the field, in the flow, where nothing covers the buttons.
  return (
    <>
      {frame}
      {problem === null ? null : (
        <p id={messageId} data-slot="data-table-cell-editor-problem" className="mt-1 text-xs text-destructive">
          {problem}
        </p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={cancel}>
          {labels.cancel}
        </Button>
        <Button type="button" size="sm" onClick={(): void => commit(null)}>
          {labels.save}
        </Button>
      </div>
    </>
  );
}

/** One editable cell: its renderer with the shown value, the editing affordances, and the editor when open. */
export function DataTableEditableCell<TData extends RowData>(props: DataTableEditableCellProps<TData>): React.ReactNode {
  const { context, render, editing, rowLabel } = props;
  const { row, column, table } = context;
  const state = useGridTableStore<GridEditingState>(editing.store);
  const runtime = useGridRuntime();
  const format = useDataTableCellFormat();
  const element = React.useRef<HTMLDivElement | null>(null);
  const focusAfter = React.useRef<{ readonly move: GridEditMove | null } | null>(null);
  const surface: DataTableEditSurface = useInDataTableCard() ? "card" : "table";
  const viewer = { separators: numberSeparatorsOf(format.region.locale), timeZone: format.region.timeZone };
  const target = editTargetOf(row, column, state, viewer);
  const underlying = toGridEditValue(row.getValue<CellData>(column.id));
  const shown = target?.shown ?? underlying;
  const overlaid = !areGridEditValuesEqual(shown, underlying);
  const display =
    render === undefined ? plainText(shown) : flexRender(render, overlaid ? contextShowing(context, shown) : context);
  const session = state.session;
  const open =
    target !== null && session.status !== "idle" && isSameGridEditCell(session.cell, target.cell) && state.surface === surface;
  // Focus goes back once the editor has gone, so the roving focus finds the cell with nothing in it.
  React.useLayoutEffect((): void => {
    const after = focusAfter.current;
    if (open || after === null) return;
    focusAfter.current = null;
    if (surface === "table") focusCellAfterEdit(element.current, after.move);
    else element.current?.querySelector<HTMLElement>('[data-slot="data-table-card-edit"]')?.focus();
  });
  if (target === null) return <>{display}</>;
  const names = editNamesOf(table, rowLabel, target.cell);
  const label = editing.labels.editor(names.column, names.row);
  const voice: DataTableEditingVoice = {
    announce: runtime.announce,
    names: (cell) => editNamesOf(table, rowLabel, cell),
  };
  const pending = isGridCellWritePending(state.writes, target.cell);
  const failure = gridCellFailure(state.writes, target.cell);
  const failureText = failure === null ? null : failureMessage(editing.labels, failure, names);

  const control = target.behaviour.inline;
  if (control !== null) {
    return (
      <div
        ref={element}
        data-slot="data-table-editable-cell"
        data-inline=""
        data-pending={pending || undefined}
        data-failed={failure?.kind}
        className="inline-flex items-center gap-1.5"
      >
        <DataTableInlineCellEditor
          control={control}
          value={shown}
          label={label}
          disabled={pending}
          density={runtime.state.density}
          onChange={(value: GridEditValue): void => {
            void writeCell(editing, voice, { cell: target.cell, previous: shown, value, origin: "edit" });
          }}
        />
        <CellMarks pending={pending} failureText={failureText} savingLabel={editing.labels.saving} />
      </div>
    );
  }

  /** Opens the editor here, from a pointer. */
  const start = (): void => {
    if (state.session.status !== "idle") return;
    openCellEditor(editing, voice, {
      cell: target.cell,
      initial: target.shown,
      draft: target.behaviour.draftOf(target.shown, null),
      surface,
      seeded: false,
    });
  };
  const marks = <CellMarks pending={pending} failureText={failureText} savingLabel={editing.labels.saving} />;
  const frame = open ? (
    <CellEditorFrame
      target={target}
      session={session}
      seeded={state.seeded}
      surface={surface}
      editing={editing}
      voice={voice}
      label={label}
      returnFocus={(move: GridEditMove | null): void => {
        focusAfter.current = { move };
      }}
    />
  ) : null;
  const attributes = {
    "data-slot": "data-table-editable-cell",
    "data-editing": open || undefined,
    "data-pending": pending || undefined,
    "data-failed": failure?.kind,
  };
  if (surface === "card") {
    // A card has no cell focus to type into: a visible button opens the field, in the flow, with Save and Cancel.
    return (
      <div ref={element} {...attributes} className="flex min-w-0 flex-col items-stretch gap-1">
        {frame ?? (
          <div className="flex min-w-0 items-center gap-1">
            <div className={cn("min-w-0 flex-1", pending ? "text-muted-foreground" : "")}>{display}</div>
            {marks}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={editing.labels.edit(names.column)}
              data-slot="data-table-card-edit"
              className="shrink-0 text-muted-foreground"
              onClick={start}
            >
              <PencilIcon aria-hidden="true" className="size-4" />
            </Button>
          </div>
        )}
      </div>
    );
  }
  // In a table the value keeps its place under the editor, so the row does not change size.
  return (
    <div ref={element} {...attributes} className="flex min-w-0 items-center gap-1">
      <div className={cn("min-w-0 flex-1", open ? "invisible" : "", pending ? "text-muted-foreground" : "")}>{display}</div>
      {frame ?? (
        <>
          {marks}
          {pending || failure !== null ? null : (
            <PencilIcon
              aria-hidden="true"
              data-slot="data-table-edit-hint"
              className="size-3.5 shrink-0 text-muted-foreground opacity-0 motion-safe:transition-opacity [td:focus-visible_&]:opacity-100 [td:hover_&]:opacity-100"
            />
          )}
        </>
      )}
    </div>
  );
}

/** A cell's marks: a faint pulse while its save is on its way, or the reason its save did not stick. */
function CellMarks(props: {
  readonly pending: boolean;
  readonly failureText: string | null;
  readonly savingLabel: string;
}): React.JSX.Element | null {
  const { pending, failureText, savingLabel } = props;
  if (pending) {
    return (
      <span data-slot="data-table-cell-pending" className="flex shrink-0 items-center">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-primary/70 motion-safe:animate-pulse" />
        <span className="sr-only">{savingLabel}</span>
      </span>
    );
  }
  if (failureText === null) return null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span data-slot="data-table-cell-failure" className="flex shrink-0 items-center text-destructive">
            <CircleAlertIcon aria-hidden="true" className="size-3.5" />
            <span className="sr-only">{failureText}</span>
          </span>
        }
      />
      <TooltipContent aria-hidden="true">{failureText}</TooltipContent>
    </Tooltip>
  );
}

/** The store cells of a table share, for tests and the surface. */
export type DataTableEditingStore = GridTableStore<GridEditingState>;
