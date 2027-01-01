"use client";

// The rows of an analytics DataTable: a record's row, a group's header row, a subtotal row and the grand-total row.
// The first cell of a group, subtotal or total row is its row header (`th scope="row"`), so every number in the row is
// read with the row's name. Group rows carry `aria-level` and `aria-expanded`, and their toggle is a button that says
// what it does. Indentation uses logical insets, so the hierarchy reads the right way in right-to-left text too.

import type { AggregateEntry } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { TableCell, TableHead, TableRow } from "@repo/ui/components/table";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid";
import type { AggregationLabels } from "@repo/ui/internal/data-grid/features/aggregation/aggregation-labels";
import type { AppliedMeasure, GridRow } from "@repo/ui/internal/data-grid/features/analytics/use-grouped-model";
import { cn } from "@repo/ui/lib/utils";
import { type Cell, type Column, flexRender, type RowData } from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";
import * as React from "react";

import { AggregateValues } from "./aggregate-values";

/** The horizontal step of one grouping level, in rem. */
const INDENT_STEP_REM = 1.25;

/** The padding of a cell at each density. */
export const DENSITY_CELL_CLASS: Readonly<Record<"compact" | "default" | "spacious", string>> = {
  compact: "py-1",
  default: "py-2",
  spacious: "py-3",
};

/** The alignment classes of a column. */
const ALIGN_CLASS = { start: "text-start", center: "text-center", end: "text-end" } satisfies Record<string, string>;

/** The text alignment class of a column. */
export function alignClass(align: "start" | "center" | "end" | undefined): string {
  return ALIGN_CLASS[align ?? "start"];
}

/** The inline-start padding of a first cell at `depth` levels. */
function indent(depth: number): React.CSSProperties | undefined {
  return depth === 0 ? undefined : { paddingInlineStart: `${String(depth * INDENT_STEP_REM + 0.5)}rem` };
}

/** What every aggregate cell of a row needs. */
export interface AggregateCellsContext<TData extends RowData> {
  readonly columns: readonly Column<GridTableFeatures, TData>[];
  readonly measures: ReadonlyMap<string, AppliedMeasure>;
  readonly labels: AggregationLabels;
  readonly locale: string;
  readonly density: "compact" | "default" | "spacious";
}

/** The aggregates of one column, or nothing when it is not a measure. */
function aggregatesOf<TData extends RowData>(
  context: AggregateCellsContext<TData>,
  column: Column<GridTableFeatures, TData>,
  entries: readonly AggregateEntry[] | null,
): React.ReactNode {
  const measure = context.measures.get(column.id);
  return measure === undefined || entries === null ? null : (
    <AggregateValues measure={measure} entries={entries} labels={context.labels} locale={context.locale} />
  );
}

/** The cells after a row header: each column's aggregates, or an empty cell. */
function AggregateCells<TData extends RowData>({
  context,
  entries,
}: {
  readonly context: AggregateCellsContext<TData>;
  readonly entries: readonly AggregateEntry[] | null;
}): React.JSX.Element {
  return (
    <>
      {context.columns.slice(1).map((column: Column<GridTableFeatures, TData>): React.JSX.Element => (
        <TableCell
          key={column.id}
          data-column-id={column.id}
          className={cn(alignClass(column.columnDef.meta?.align), DENSITY_CELL_CLASS[context.density])}
        >
          {aggregatesOf(context, column, entries)}
        </TableCell>
      ))}
    </>
  );
}

/** The props of {@link SummaryRow}. */
export interface SummaryRowProps<TData extends RowData> {
  readonly context: AggregateCellsContext<TData>;
  /** The row's `data-slot`. */
  readonly slot: string;
  /** The row header's content. */
  readonly header: React.ReactNode;
  /** The aggregates the row shows, or `null` for none. */
  readonly entries: readonly AggregateEntry[] | null;
  readonly depth: number;
  readonly className?: string | undefined;
  /**
   * A group's row: its level (1 for the outermost) and its id. `aria-level` and `aria-expanded` on a table row are
   * valid only in a treegrid, whose arrow-key navigation is not this table's, so the level is `data-level` and the
   * open state is on the group's toggle.
   */
  readonly group?: { readonly level: number; readonly id: string } | undefined;
}

/**
 * A row of aggregates under a row header: a group's header row, a subtotal row, or the grand-total row. When the
 * first column is itself a measure, its aggregates sit in the row header after the name, so none is lost.
 */
export function SummaryRow<TData extends RowData>({
  context,
  slot,
  header,
  entries,
  depth,
  className,
  group,
}: SummaryRowProps<TData>): React.JSX.Element {
  const firstAggregates = context.columns
    .slice(0, 1)
    .map((column) => <React.Fragment key={column.id}>{aggregatesOf(context, column, entries)}</React.Fragment>);
  return (
    <TableRow data-slot={slot} data-group-id={group?.id} data-level={group?.level} className={cn("font-medium", className)}>
      <TableHead scope="row" style={indent(depth)} className={cn("h-auto font-medium", DENSITY_CELL_CLASS[context.density])}>
        <span className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1.5">{header}</span>
          {firstAggregates}
        </span>
      </TableHead>
      <AggregateCells context={context} entries={entries} />
    </TableRow>
  );
}

/** The props of {@link GroupToggle}. */
export interface GroupToggleProps {
  readonly expanded: boolean;
  /** The toggle's name: "Expand Region: North" or "Collapse Region: North". */
  readonly label: string;
  readonly onToggle: () => void;
}

/** A group's expand-and-collapse button: a chevron that points along the reading direction, and down when open. */
export function GroupToggle({ expanded, label, onToggle }: GroupToggleProps): React.JSX.Element {
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-expanded={expanded}
      aria-label={label}
      data-slot="data-table-group-toggle"
      onClick={onToggle}
    >
      <ChevronRight
        aria-hidden="true"
        className={cn("motion-safe:transition-transform motion-safe:duration-200", expanded ? "rotate-90" : "rtl:-scale-x-100")}
      />
    </Button>
  );
}

/** The props of {@link RecordRow}. */
export interface RecordRowProps<TData extends RowData> {
  readonly row: GridRow<TData>;
  readonly depth: number;
  readonly density: "compact" | "default" | "spacious";
  /** Classes for the whole row, such as a conditional format's tone. */
  readonly rowClassName?: string | undefined;
  /** Classes for one cell, such as a conditional format's tone. */
  readonly cellClassName?: ((columnId: string) => string | undefined) | undefined;
}

/** A record's row, its cells rendered by their columns, the first one indented under its group. */
export function RecordRow<TData extends RowData>({
  row,
  depth,
  density,
  rowClassName,
  cellClassName,
}: RecordRowProps<TData>): React.JSX.Element {
  return (
    <TableRow data-row-id={row.id} className={rowClassName}>
      {row.getAllCells().map((cell: Cell<GridTableFeatures, TData>, index: number): React.JSX.Element => (
        <TableCell
          key={cell.id}
          style={index === 0 ? indent(depth) : undefined}
          className={cn(
            alignClass(cell.column.columnDef.meta?.align),
            DENSITY_CELL_CLASS[density],
            cellClassName?.(cell.column.id),
          )}
        >
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </TableCell>
      ))}
    </TableRow>
  );
}
