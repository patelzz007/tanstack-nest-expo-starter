"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The rows as cards, for narrow screens (spec §5.12 responsive layout; plan 2.3 "mobile cards"). Each row is one item
// of a list: its first data column is the card's title, the other data columns are name and value pairs, and the
// columns without data (a selection checkbox, row actions) keep their place before or after the title, so every
// control a row has is in its card and reachable by keyboard. Which of the table and the cards shows is decided by
// CSS alone, so a server render and the first client render are the same markup. With no rows the table shows on
// every screen, because it is what says "loading", "no rows" or what went wrong.

import { gridColumnLabel, gridVisibleCells, hasTableFeature } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import { cn } from "@repo/ui/lib/utils";
import { type Cell, flexRender, type Row, type RowData } from "@tanstack/react-table";
import * as React from "react";

/** The widths at which the table replaces the cards, as the theme names them. */
export type DataTableCardsBreakpoint = "sm" | "md" | "lg" | "xl";

/** The classes that show the table from the breakpoint up. Whole class names, so the stylesheet keeps them. */
const WIDE: Readonly<Record<DataTableCardsBreakpoint, string>> = {
  sm: "hidden sm:block",
  md: "hidden md:block",
  lg: "hidden lg:block",
  xl: "hidden xl:block",
};

/** The classes that show the cards below the breakpoint. */
const NARROW: Readonly<Record<DataTableCardsBreakpoint, string>> = {
  sm: "sm:hidden",
  md: "md:hidden",
  lg: "lg:hidden",
  xl: "xl:hidden",
};

/** A card's parts: the controls before the title, the title, the name and value pairs, the controls after. */
interface CardParts<TData extends RowData> {
  readonly before: readonly Cell<GridTableFeatures, TData>[];
  readonly title: Cell<GridTableFeatures, TData> | undefined;
  readonly fields: readonly Cell<GridTableFeatures, TData>[];
  readonly after: readonly Cell<GridTableFeatures, TData>[];
}

/** Whether a cell shows data, rather than a control a feature or the consumer added. */
function holdsData<TData extends RowData>(cell: Cell<GridTableFeatures, TData>): boolean {
  return cell.column.accessorFn !== undefined;
}

/** Splits a row's visible cells into a card's parts. */
export function cardPartsOf<TData extends RowData>(cells: readonly Cell<GridTableFeatures, TData>[]): CardParts<TData> {
  const first = cells.findIndex(holdsData);
  if (first === -1) return { before: [], title: undefined, fields: [], after: cells };
  const rest = cells.slice(first + 1);
  return {
    before: cells.slice(0, first),
    title: cells.at(first),
    fields: rest.filter(holdsData),
    after: rest.filter((cell: Cell<GridTableFeatures, TData>): boolean => !holdsData(cell)),
  };
}

/** A cell's content. */
function contentOf<TData extends RowData>(cell: Cell<GridTableFeatures, TData>): React.ReactNode {
  return flexRender(cell.column.columnDef.cell, cell.getContext());
}

/** The controls of a card, such as its checkbox or its actions. */
function CardControls<TData extends RowData>({
  cells,
}: {
  readonly cells: readonly Cell<GridTableFeatures, TData>[];
}): React.JSX.Element | null {
  if (cells.length === 0) return null;
  return (
    <div className="flex shrink-0 items-center gap-1">
      {cells.map((cell: Cell<GridTableFeatures, TData>): React.JSX.Element => (
        <div key={cell.id} data-column-id={cell.column.id} className="flex items-center">
          {contentOf(cell)}
        </div>
      ))}
    </div>
  );
}

/** One row as a card. */
function DataTableCard<TData extends RowData>({
  row,
  view,
}: {
  readonly row: Row<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
}): React.JSX.Element {
  const { runtime } = view;
  const parts = cardPartsOf(gridVisibleCells(row));
  const selected =
    hasTableFeature(row.table, "rowSelectionFeature") && runtime.selection.isSelected(runtime.state.rowSelection, row.id);
  return (
    <li
      data-slot="data-table-card"
      data-card-row-id={row.id}
      data-state={selected ? "selected" : undefined}
      className="rounded-md border bg-card p-3 text-sm text-card-foreground data-[state=selected]:bg-muted forced-colors:data-[state=selected]:bg-[Highlight] forced-colors:data-[state=selected]:text-[HighlightText]"
    >
      <div className="flex items-start gap-2">
        <CardControls cells={parts.before} />
        <div className="min-w-0 flex-1 font-medium break-words" data-slot="data-table-card-title">
          {parts.title === undefined ? null : contentOf(parts.title)}
        </div>
        <CardControls cells={parts.after} />
      </div>
      {parts.fields.length === 0 ? null : (
        <dl className="mt-2 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1">
          {parts.fields.map((cell: Cell<GridTableFeatures, TData>): React.JSX.Element => (
            <React.Fragment key={cell.id}>
              <dt className="text-muted-foreground">{gridColumnLabel(cell.column)}</dt>
              <dd className="min-w-0 break-words" data-column-id={cell.column.id}>
                {contentOf(cell)}
              </dd>
            </React.Fragment>
          ))}
        </dl>
      )}
    </li>
  );
}

/** The props of `DataTableCardsSwitch`. */
export interface DataTableCardsSwitchProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly breakpoint: DataTableCardsBreakpoint;
  /** The table, shown from the breakpoint up. */
  readonly children: React.ReactNode;
}

/** The table from the breakpoint up, and the rows as a list of cards below it. */
export function DataTableCardsSwitch<TData extends RowData>(props: DataTableCardsSwitchProps<TData>): React.ReactNode {
  const { view, breakpoint, children } = props;
  const { rows } = view.table.getRowModel();
  if (rows.length === 0) return children;
  return (
    <>
      <div data-slot="data-table-wide" className={WIDE[breakpoint]}>
        {children}
      </div>
      <ul role="list" data-slot="data-table-cards" className={cn("flex flex-col gap-2", NARROW[breakpoint])}>
        {rows.map((row: Row<GridTableFeatures, TData>): React.JSX.Element => (
          <DataTableCard key={row.id} row={row} view={view} />
        ))}
      </ul>
    </>
  );
}
