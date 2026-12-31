"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The toolbar's Reorder panel (spec §5.4 "column ordering", §5.12). The data columns are listed block by block (pinned
// to start, the middle, pinned to end), each with a drag handle and Move up / Move down buttons. The kit's sortable
// list does the dragging with dnd-kit: the pointer, touch, or the keyboard (Space or Enter lifts, the arrows move,
// Space or Enter drops, Escape cancels), with instructions and announcements by column name and position. The buttons
// are the simple path: focus stays on the pressed button as its column moves, and the new place is announced. Each
// block is its own list, so a column never leaves its block. "Reset order" puts back the order the table started with.

import { Button } from "@repo/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@repo/ui/components/popover";
import { Sortable, SortableItem, SortableItemHandle, type SortableLabels } from "@repo/ui/components/sortable";
import {
  applyBlockOrder,
  blockColumns,
  columnOrderTriggerId,
  GRID_COLUMN_BLOCKS,
  resetOrder,
} from "@repo/ui/internal/data-grid/features/column-ordering/column-blocks";
import { type GridColumnBlock, moveBy } from "@repo/ui/internal/data-grid/features/column-ordering/column-order";
import type { ColumnOrderingLabels } from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering-labels";
import { isColumnVisible } from "@repo/ui/internal/data-grid/features/column-visibility/column-list";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridState } from "@repo/ui/internal/data-grid/grid-state";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Column, RowData } from "@tanstack/react-table";
import { ArrowDownIcon, ArrowDownUpIcon, ArrowUpIcon, GripVerticalIcon } from "lucide-react";
import * as React from "react";

/** The props of `DataTableColumnOrderPanel`. */
export interface DataTableColumnOrderPanelProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly labels: ColumnOrderingLabels;
}

/** Which move button gets focus back once its column has moved. */
interface MoveFocus {
  readonly id: string;
  readonly control: "up" | "down";
}

/** The order slices as the table started. */
type InitialOrder = Pick<GridState, "columnOrder" | "columnPinning">;

/** Whether two id lists are equal. */
function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id: string, index: number): boolean => b.at(index) === id);
}

/** The kit sortable's screen-reader copy for one block, in column names and positions. */
export function sortableLabelsOf(
  labels: ColumnOrderingLabels,
  names: ReadonlyMap<string, string>,
  ids: readonly string[],
): SortableLabels {
  const name = (id: string): string => names.get(id) ?? id;
  const position = (id: string): number => ids.indexOf(id) + 1;
  return {
    instructions: labels.dragInstructions,
    pickedUp: (id: string): string => labels.pickedUp(name(id), position(id), ids.length),
    // dnd-kit reports the lifted column over its own place right after the pick-up; that says the pick-up again.
    movedOver: (id: string, overId: string): string =>
      id === overId ? labels.pickedUp(name(id), position(id), ids.length) : labels.over(name(id), position(overId), ids.length),
    movedOutside: (id: string): string => labels.over(name(id), position(id), ids.length),
    dropped: (id: string, overId: string): string =>
      id === overId ? labels.unchanged(name(id)) : labels.moved(name(id), position(overId), ids.length),
    droppedOutside: (id: string): string => labels.unchanged(name(id)),
    cancelled: (id: string): string => labels.cancelled(name(id), position(id), ids.length),
  };
}

/** One block's sortable list. */
function OrderBlock<TData extends RowData>(props: {
  readonly view: GridView<TData>;
  readonly labels: ColumnOrderingLabels;
  readonly block: GridColumnBlock;
  readonly columns: readonly Column<GridTableFeatures, TData>[];
  readonly onMove: (block: GridColumnBlock, ids: readonly string[], focus: MoveFocus | null) => void;
  readonly onDragging: (dragging: boolean) => void;
}): React.JSX.Element {
  const { view, labels, block, columns, onMove, onDragging } = props;
  const ids = columns.map((column: Column<GridTableFeatures, TData>): string => column.id);
  const names = new Map(
    columns.map((column: Column<GridTableFeatures, TData>): readonly [string, string] => [column.id, gridColumnLabel(column)]),
  );
  const headingId = `${view.runtime.id}-order-${block}`;

  /** Moves a column one place with its button, and says where it went. */
  const step = (column: Column<GridTableFeatures, TData>, by: number): void => {
    const next = moveBy(ids, column.id, by);
    onMove(block, next, { id: column.id, control: by < 0 ? "up" : "down" });
    view.runtime.announce(labels.moved(gridColumnLabel(column), next.indexOf(column.id) + 1, ids.length));
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1">
      <h3 id={headingId} className="text-xs font-medium text-muted-foreground">
        {labels.blocks[block]}
      </h3>
      <Sortable<string>
        value={[...ids]}
        getItemValue={(id: string): string => id}
        onValueChange={(next: string[]): void => onMove(block, next, null)}
        onDragStart={(): void => onDragging(true)}
        onDragEnd={(): void => onDragging(false)}
        onDragCancel={(): void => onDragging(false)}
        labels={sortableLabelsOf(labels, names, ids)}
        render={<ul className="flex flex-col gap-0.5" />}
      >
        {columns.map((column: Column<GridTableFeatures, TData>, index: number): React.JSX.Element => {
          const label = gridColumnLabel(column);
          return (
            <SortableItem
              key={column.id}
              value={column.id}
              data-column-id={column.id}
              render={<li className="flex items-center gap-1 rounded-md bg-popover py-0.5 pe-0.5" />}
            >
              <SortableItemHandle
                render={<Button variant="ghost" size="icon-xs" aria-label={labels.drag(label)} className="touch-none" />}
              >
                <GripVerticalIcon aria-hidden />
              </SortableItemHandle>
              <span className="min-w-0 flex-1 truncate">
                {label}
                {isColumnVisible(column) ? null : <span className="text-xs text-muted-foreground">{` (${labels.hidden})`}</span>}
              </span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={labels.moveUp(label)}
                data-move="up"
                disabled={index === 0}
                focusableWhenDisabled
                onClick={(): void => step(column, -1)}
              >
                <ArrowUpIcon aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={labels.moveDown(label)}
                data-move="down"
                disabled={index === columns.length - 1}
                focusableWhenDisabled
                onClick={(): void => step(column, 1)}
              >
                <ArrowDownIcon aria-hidden />
              </Button>
            </SortableItem>
          );
        })}
      </Sortable>
    </section>
  );
}

/** A toolbar panel that reorders the table's columns within their blocks. */
export function DataTableColumnOrderPanel<TData extends RowData>({
  view,
  labels,
}: DataTableColumnOrderPanelProps<TData>): React.JSX.Element {
  const { runtime } = view;
  const [initial] = React.useState((): InitialOrder => ({
    columnOrder: runtime.state.columnOrder,
    columnPinning: runtime.state.columnPinning,
  }));
  const [open, setOpen] = React.useState(false);
  const panel = React.useRef<HTMLDivElement>(null);
  const focus = React.useRef<MoveFocus | null>(null);
  const dragging = React.useRef(false);

  // React moves a reordered item's element, which loses its focus; the pressed button gets it back.
  React.useEffect((): void => {
    const target = focus.current;
    if (target === null) return;
    focus.current = null;
    panel.current
      ?.querySelector<HTMLElement>(`[data-column-id="${CSS.escape(target.id)}"] [data-move="${target.control}"]`)
      ?.focus();
  });

  const { columnOrder, columnPinning } = runtime.state;
  const changed =
    !sameIds(columnOrder, initial.columnOrder) ||
    !sameIds(columnPinning.start, initial.columnPinning.start) ||
    !sameIds(columnPinning.end, initial.columnPinning.end);

  /** Writes a block's new order, remembering which button to refocus. */
  const onMove = (block: GridColumnBlock, ids: readonly string[], next: MoveFocus | null): void => {
    focus.current = next;
    applyBlockOrder(view, block, ids);
  };

  /** Puts the order back as the table started. */
  const reset = (): void => {
    resetOrder(runtime, initial);
    runtime.announce(labels.resetDone);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next: boolean, details): void => {
        // Escape during a keyboard drag cancels the drag, not the panel.
        if (!next && dragging.current && details.reason === "escape-key") {
          details.cancel();
          return;
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger
        id={columnOrderTriggerId(runtime.id)}
        data-slot="data-table-column-order"
        render={<Button variant="outline" size="sm" />}
      >
        <ArrowDownUpIcon aria-hidden />
        {labels.trigger}
      </PopoverTrigger>
      <PopoverContent ref={panel} align="end" className="w-72 gap-3">
        <PopoverHeader>
          <PopoverTitle>{labels.title}</PopoverTitle>
          <PopoverDescription className="text-xs">{labels.description}</PopoverDescription>
        </PopoverHeader>
        {GRID_COLUMN_BLOCKS.map((block: GridColumnBlock): React.ReactNode => {
          const columns = blockColumns(view, block);
          return columns.length === 0 ? null : (
            <OrderBlock
              key={block}
              view={view}
              labels={labels}
              block={block}
              columns={columns}
              onMove={onMove}
              onDragging={(next: boolean): void => {
                dragging.current = next;
              }}
            />
          );
        })}
        <Button variant="outline" size="sm" disabled={!changed} focusableWhenDisabled onClick={reset} className="self-start">
          {labels.reset}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
