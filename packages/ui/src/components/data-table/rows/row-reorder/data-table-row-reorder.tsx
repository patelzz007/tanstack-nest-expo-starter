"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// Rows in a manual order (spec §5.8 "row reordering"; Phase 4.2). dnd-kit's sortable list does the dragging: the table
// sits in a `DndContext` and a `SortableContext` of the movable rows, and each row's own `<tr>` is a sortable item,
// dragged by the handle at its start, with the pointer, touch or the keyboard (Space lifts, the arrows move, Space
// drops, Escape cancels), with announcements by row name. "Move up" and "Move down" buttons are the simple path.
//
// A move is a `GridRowMoveCommand` (the row and the row it now sits before) sent to the consumer's command port, or
// to `onMove` for local data. The row is busy until the answer; an applied move is announced and the rows read again;
// a refused one, a conflict or a failure shows a message, and the row stays where it was. The grid has no order of
// its own: rows change place only when the consumer's data does, so a refused move needs no undoing. Sorting turns
// the manual order off, and only unpinned top-level rows move.

import {
  DndContext,
  type DraggableAttributes,
  type DraggableSyntheticListeners,
  type DragEndEvent,
  type DragStartEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { gridApplied, type GridCommandPort, type GridCommandResult, type GridRowMoveCommand } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { DataTableRowProps } from "@repo/ui/components/data-table/rows/data-table-row-props";
import type { GridRowLabel } from "@repo/ui/components/data-table/rows/row-label";
import { type GridTableStore, useGridTableStore } from "@repo/ui/components/data-table/rows/table-store";
import { createDragAndDropAccessibility, DRAG_AND_DROP_PRESETS } from "@repo/ui/components/sortable";
import type { RowReorderLabels } from "@repo/ui/internal/data-grid/features/row-reorder/row-reorder-labels";
import { type GridRuntime, type GridView, useGridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import { refusalReason } from "@repo/ui/internal/data-grid/refusals/refusal-reason";
import type { Row, RowData, Table } from "@tanstack/react-table";
import { cn } from "cn";
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon } from "lucide-react";
import * as React from "react";

/** Which move button to give focus back to once its row has moved. */
export interface RowReorderFocus {
  readonly rowId: string;
  readonly control: "up" | "down";
}

/** The reorder feature's own state for one table. */
export interface RowReorderState {
  /** The row whose move is waiting for an answer; one move at a time. */
  readonly pendingRowId: string | null;
  /** Why the last move did not happen, until dismissed. */
  readonly message: string | null;
  readonly focus: RowReorderFocus | null;
  /** The row being dragged, which a windowed body keeps mounted until it is dropped. */
  readonly dragging: string | null;
}

/** The reorder state before anything moved. */
export const INITIAL_ROW_REORDER_STATE: RowReorderState = { pendingRowId: null, message: null, focus: null, dragging: null };

/** What the feature hands its parts: its copy, its row names, its state, and the move itself. */
export interface RowReorderController {
  readonly labels: RowReorderLabels;
  readonly rowLabel: GridRowLabel;
  /** The state of each table, found by its TanStack store (`table.store`), which every view of one table shares. */
  readonly stores: { of(table: object): GridTableStore<RowReorderState> };
  /** Moves `row`, one of `rows`, to `to` (in the movable rows' order) and reports how it went. */
  move<TData extends RowData>(
    runtime: GridRuntime,
    store: GridTableStore<RowReorderState>,
    rows: readonly Row<GridTableFeatures, TData>[],
    row: Row<GridTableFeatures, TData>,
    to: number,
    focus: RowReorderFocus | null,
  ): Promise<void>;
}

/** Where a move goes: the consumer's command port, or `onMove` for local data. */
export interface RowReorderTarget {
  readonly port?: GridCommandPort<GridRowMoveCommand> | undefined;
  readonly onMove?: ((command: GridRowMoveCommand) => void) | undefined;
  readonly newCommandId: () => string;
  readonly labels: RowReorderLabels;
  readonly rowLabel: GridRowLabel;
  readonly stores: { of(table: object): GridTableStore<RowReorderState> };
}

/** The rows that can move: the scrolling (unpinned) top-level rows, in display order. */
export function gridMovableRowsOf<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  runtime: GridRuntime,
): readonly Row<GridTableFeatures, TData>[] {
  const rows = runtime.features.has("rowPinning") ? table.getCenterRows() : table.getRowModel().rows;
  return rows.filter((row: Row<GridTableFeatures, TData>): boolean => row.depth === 0);
}

/** Each row's name by its id, for the drag announcements; an id that is not among `rows` names itself. */
export function gridRowNamesOf<TData extends RowData>(
  rows: readonly Row<GridTableFeatures, TData>[],
  rowLabel: GridRowLabel,
): (id: string) => string {
  const names = new Map(rows.map((row: Row<GridTableFeatures, TData>): readonly [string, string] => [row.id, rowLabel(row)]));
  return (id: string): string => names.get(id) ?? id;
}

/** Whether the manual order is off for every row: the rows are sorted, or a move is waiting for its answer. */
function isLocked(runtime: GridRuntime, state: RowReorderState): boolean {
  return runtime.state.sorting.length > 0 || state.pendingRowId !== null;
}

/** The message for a move that did not happen, or `null` for an applied one. */
function messageOf(result: GridCommandResult | null, row: string, labels: RowReorderLabels): string | null {
  if (result === null) return labels.failed(row);
  switch (result.kind) {
    case "applied":
      return null;
    case "rejected":
      return labels.rejected(row, refusalReason(result, labels.refusals));
    case "conflict":
      return labels.conflict(row);
  }
}

/** The move's controller over its target. */
export function createRowReorderController(target: RowReorderTarget): RowReorderController {
  const { port, onMove, newCommandId, labels, rowLabel, stores } = target;

  /** Sends the command where it goes; `null` when sending failed. */
  const execute = async (command: GridRowMoveCommand): Promise<GridCommandResult | null> => {
    try {
      if (port !== undefined) return await port.execute(command, {});
      onMove?.(command);
      return gridApplied(command.commandId);
    } catch {
      return null;
    }
  };

  return {
    labels,
    rowLabel,
    stores,
    move: async <TData extends RowData>(
      runtime: GridRuntime,
      store: GridTableStore<RowReorderState>,
      rows: readonly Row<GridTableFeatures, TData>[],
      row: Row<GridTableFeatures, TData>,
      to: number,
      focus: RowReorderFocus | null,
    ): Promise<void> => {
      const order = arrayMove([...rows], rows.indexOf(row), to);
      const before = order.at(to + 1);
      const name = rowLabel(row);
      const command: GridRowMoveCommand = {
        type: "row.move",
        commandId: newCommandId(),
        rowId: row.id,
        beforeRowId: before === undefined ? null : before.id,
      };
      store.update((previous: RowReorderState): RowReorderState => ({ ...previous, pendingRowId: row.id, message: null, focus }));
      const result = await execute(command);
      const message = messageOf(result, name, labels);
      store.update((previous: RowReorderState): RowReorderState => ({ ...previous, pendingRowId: null, message }));
      if (message !== null) return;
      runtime.announce(labels.moved(name, before === undefined ? null : rowLabel(before)));
      runtime.data.retry();
    },
  };
}

/** What a sortable row tells its handle. */
interface SortableRowValue {
  readonly attributes: DraggableAttributes | undefined;
  readonly listeners: DraggableSyntheticListeners;
  readonly setActivatorNodeRef: ((element: HTMLElement | null) => void) | undefined;
  readonly disabled: boolean;
}

const SortableRowContext = React.createContext<SortableRowValue>({
  attributes: undefined,
  listeners: undefined,
  setActivatorNodeRef: undefined,
  disabled: true,
});

/** The props of `DataTableReorderHost`. */
export interface DataTableReorderHostProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly controller: RowReorderController;
  readonly children: React.ReactNode;
}

/** The drag-and-drop context of the table's rows, and the message of a move that did not happen. */
export function DataTableReorderHost<TData extends RowData>(props: DataTableReorderHostProps<TData>): React.JSX.Element {
  const { view, controller, children } = props;
  const { table, runtime } = view;
  const { labels } = controller;
  const store = controller.stores.of(table.store);
  const state = useGridTableStore(store);
  const sensors = useSensors(
    useSensor(MouseSensor, DRAG_AND_DROP_PRESETS.mouse),
    useSensor(TouchSensor, DRAG_AND_DROP_PRESETS.touch),
    useSensor(KeyboardSensor, DRAG_AND_DROP_PRESETS.keyboard),
  );
  const rows = gridMovableRowsOf(table, runtime);
  const ids = rows.map((row: Row<GridTableFeatures, TData>): string => row.id);
  const nameOf = gridRowNamesOf(rows, controller.rowLabel);
  const accessibility = createDragAndDropAccessibility(
    {
      instructions: labels.instructions,
      pickedUp: (id: string): string => labels.pickedUp(nameOf(id)),
      movedOver: (id: string, over: string): string => labels.movedOver(nameOf(id), nameOf(over)),
      movedOutside: (id: string): string => labels.movedOutside(nameOf(id)),
      dropped: (id: string, over: string): string => labels.dropped(nameOf(id), nameOf(over)),
      droppedOutside: (id: string): string => labels.droppedOutside(nameOf(id)),
      cancelled: (id: string): string => labels.cancelled(nameOf(id)),
    },
    undefined,
  );

  /** Names the dragged row (or none), so a windowed body keeps it mounted while it is held. */
  const hold = (dragging: string | null): void =>
    store.update((previous: RowReorderState): RowReorderState => ({ ...previous, dragging }));

  /** Moves the dropped row to the place of the row it was dropped over. */
  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    hold(null);
    const row = rows.find((each: Row<GridTableFeatures, TData>): boolean => each.id === String(active.id));
    const to = over === null ? -1 : ids.indexOf(String(over.id));
    if (row === undefined || to === -1 || row.id === ids.at(to)) return;
    void controller.move(runtime, store, rows, row, to, null);
  };

  return (
    <>
      {state.message === null ? null : (
        <div
          role="alert"
          data-slot="data-table-reorder-message"
          className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 p-2 text-sm text-destructive"
        >
          <span>{state.message}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={(): void => store.update((previous: RowReorderState): RowReorderState => ({ ...previous, message: null }))}
          >
            {labels.dismiss}
          </Button>
        </div>
      )}
      <DndContext
        id={`${runtime.id}-reorder`}
        sensors={sensors}
        accessibility={accessibility}
        measuring={DRAG_AND_DROP_PRESETS.measuring}
        onDragStart={({ active }: DragStartEvent): void => hold(String(active.id))}
        onDragCancel={(): void => hold(null)}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          {children}
        </SortableContext>
      </DndContext>
    </>
  );
}

/** The props of `DataTableSortableRow`. */
export interface DataTableSortableRowProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly controller: RowReorderController;
  /** The row's element. */
  readonly children: React.ReactElement;
}

/** Makes a row's own `<tr>` a sortable item, busy while its move waits for an answer. */
export function DataTableSortableRow<TData extends RowData>(props: DataTableSortableRowProps<TData>): React.JSX.Element {
  const { row, controller, children } = props;
  const runtime = useGridRuntime();
  const state = useGridTableStore(controller.stores.of(row.table.store));
  const movable = row.depth === 0 && (!runtime.features.has("rowPinning") || row.getIsPinned() === false);
  const disabled = !movable || isLocked(runtime, state);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: row.id,
    disabled,
  });
  const busy = state.pendingRowId === row.id;
  return (
    <SortableRowContext value={{ attributes, listeners, setActivatorNodeRef, disabled }}>
      <DataTableRowProps
        ref={setNodeRef}
        aria-busy={busy || undefined}
        data-busy={busy ? "true" : undefined}
        data-dragging={isDragging ? "true" : undefined}
        style={{ transform: CSS.Translate.toString(transform), transition }}
        className="data-[busy=true]:opacity-60 data-[dragging=true]:relative data-[dragging=true]:z-[2] data-[dragging=true]:bg-background data-[dragging=true]:shadow-md motion-reduce:transition-none!"
      >
        {children}
      </DataTableRowProps>
    </SortableRowContext>
  );
}

/** The props of `DataTableReorderControls`. */
export interface DataTableReorderControlsProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly controller: RowReorderController;
}

const CONTROL_CLASS =
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent motion-reduce:transition-none";

/** A row's drag handle and its "Move up" and "Move down" buttons. */
export function DataTableReorderControls<TData extends RowData>(props: DataTableReorderControlsProps<TData>): React.JSX.Element {
  const { row, controller } = props;
  const { labels } = controller;
  const runtime = useGridRuntime();
  const store = controller.stores.of(row.table.store);
  const state = useGridTableStore(store);
  const handle = React.use(SortableRowContext);
  const up = React.useRef<HTMLElement>(null);
  const down = React.useRef<HTMLElement>(null);
  const rows = gridMovableRowsOf(row.table, runtime);
  const index = rows.findIndex((each: Row<GridTableFeatures, TData>): boolean => each.id === row.id);
  const locked = index === -1 || isLocked(runtime, state);
  const name = controller.rowLabel(row);
  const { focus } = state;

  // A row that moved may come back as a new element, so the button that moved it takes focus again when focus fell
  // to the page.
  React.useEffect((): void => {
    const button = focus?.rowId === row.id ? (focus.control === "up" ? up.current : down.current) : null;
    if (button !== null && button.ownerDocument.activeElement === button.ownerDocument.body) button.focus();
  });

  /** Moves the row to `to` among the movable rows, when it can go there. */
  const moveTo = (to: number, control: "up" | "down"): void => {
    if (locked || to < 0 || to >= rows.length) return;
    void controller.move(runtime, store, rows, row, to, { rowId: row.id, control });
  };

  return (
    <span data-slot="data-table-reorder-controls" className="inline-flex items-center gap-0.5">
      <button
        type="button"
        ref={handle.setActivatorNodeRef}
        {...handle.attributes}
        {...handle.listeners}
        aria-label={labels.handle(name)}
        aria-disabled={handle.disabled}
        data-slot="data-table-reorder-handle"
        className={cn(
          "inline-flex size-7 shrink-0 cursor-grab items-center justify-center rounded-sm text-muted-foreground motion-safe:transition-colors",
          "outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden",
          CONTROL_CLASS,
        )}
      >
        <GripVerticalIcon aria-hidden className="size-4" />
      </button>
      <Button
        ref={up}
        variant="ghost"
        size="icon-xs"
        aria-label={labels.moveUp(name)}
        aria-disabled={locked || index === 0}
        className={CONTROL_CLASS}
        onClick={(): void => moveTo(index - 1, "up")}
      >
        <ArrowUpIcon aria-hidden />
      </Button>
      <Button
        ref={down}
        variant="ghost"
        size="icon-xs"
        aria-label={labels.moveDown(name)}
        aria-disabled={locked || index === rows.length - 1}
        className={CONTROL_CLASS}
        onClick={(): void => moveTo(index + 1, "down")}
      >
        <ArrowDownIcon aria-hidden />
      </Button>
    </span>
  );
}
