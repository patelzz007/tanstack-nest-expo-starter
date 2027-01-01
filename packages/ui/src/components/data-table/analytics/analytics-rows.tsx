"use client";

// The rows of an analytics DataTable: a record's row, a group's header row, a subtotal row, the grand-total row, and
// the row that shows more of a group. The first data cell of a group, subtotal or total row is its row header
// (`th scope="row"`), so every number in the row is read with the row's name. The table is a treegrid: each row says
// its level, and a group's row says whether it is open. A row of a table with selection starts with its checkbox cell.
// Indentation uses logical insets, so the hierarchy reads the right way in right-to-left text too.

import type { ServerAggregateEntry } from "@repo/ui-kit-logic";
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
  /** The data columns, in the order the header shows them; a selection column is not among them. */
  readonly columns: readonly Column<GridTableFeatures, TData>[];
  readonly measures: ReadonlyMap<string, AppliedMeasure>;
  readonly labels: AggregationLabels;
  readonly locale: string;
  readonly density: "compact" | "default" | "spacious";
  /** Whether each row starts with a selection cell. */
  readonly select: boolean;
}

/** The aggregates of one column, or nothing when it is not a measure. */
function aggregatesOf<TData extends RowData>(
  context: AggregateCellsContext<TData>,
  column: Column<GridTableFeatures, TData>,
  entries: readonly ServerAggregateEntry[] | null,
): React.ReactNode {
  const measure = context.measures.get(column.id);
  return measure === undefined || entries === null ? null : (
    <AggregateValues measure={measure} entries={entries} labels={context.labels} locale={context.locale} />
  );
}

/**
 * How many columns a summary row's header spans: the leading columns that show no aggregate, so a group's name has
 * their room rather than one column's; one when the first column is a measure, which shows its figures there.
 */
export function headerSpanOf<TData extends RowData>(context: AggregateCellsContext<TData>): number {
  const first = context.columns.findIndex((column: Column<GridTableFeatures, TData>): boolean => context.measures.has(column.id));
  return first === -1 ? Math.max(1, context.columns.length) : Math.max(1, first);
}

/** The cells after a row header that spans `from` columns: each column's aggregates, or an empty cell. */
function AggregateCells<TData extends RowData>({
  context,
  entries,
  from,
}: {
  readonly context: AggregateCellsContext<TData>;
  readonly entries: readonly ServerAggregateEntry[] | null;
  readonly from: number;
}): React.JSX.Element {
  return (
    <>
      {context.columns.slice(from).map((column: Column<GridTableFeatures, TData>): React.JSX.Element => (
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

/** The selection cell that starts a row of a table with selection, or nothing. */
function LeadingCell({
  select,
  density,
  children,
}: {
  readonly select: boolean;
  readonly density: "compact" | "default" | "spacious";
  readonly children: React.ReactNode;
}): React.JSX.Element | null {
  return select ? <TableCell className={cn("w-10", DENSITY_CELL_CLASS[density])}>{children}</TableCell> : null;
}

/** The props of {@link SummaryRow}. */
export interface SummaryRowProps<TData extends RowData> {
  readonly context: AggregateCellsContext<TData>;
  /** The row's `data-slot`. */
  readonly slot: string;
  /** The row header's content. */
  readonly header: React.ReactNode;
  /** The aggregates the row shows, or `null` for none. */
  readonly entries: readonly ServerAggregateEntry[] | null;
  readonly depth: number;
  readonly className?: string | undefined;
  /** The treegrid level of the row (1 for the outermost); none for the grand total. */
  readonly level?: number | undefined;
  /** A group's row: its id and whether it is open. */
  readonly group?: { readonly id: string; readonly expanded: boolean | undefined } | undefined;
  /** The selection cell's content, such as the group's checkbox. */
  readonly leading?: React.ReactNode;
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
  level,
  group,
  leading,
}: SummaryRowProps<TData>): React.JSX.Element {
  const span = headerSpanOf(context);
  const firstAggregates = context.columns
    .slice(0, 1)
    .map((column) => <React.Fragment key={column.id}>{aggregatesOf(context, column, entries)}</React.Fragment>);
  return (
    <TableRow
      data-slot={slot}
      data-group-id={group?.id}
      data-motion-group={group === undefined || slot !== "data-table-group-row" ? undefined : group.id}
      data-level={level}
      aria-level={level}
      aria-expanded={group?.expanded}
      className={cn("font-medium", className)}
    >
      <LeadingCell select={context.select} density={context.density}>
        {leading}
      </LeadingCell>
      <TableHead
        scope="row"
        colSpan={span > 1 ? span : undefined}
        style={indent(depth)}
        className={cn("h-auto font-medium", DENSITY_CELL_CLASS[context.density])}
      >
        <span className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1.5">{header}</span>
          {firstAggregates}
        </span>
      </TableHead>
      <AggregateCells context={context} entries={entries} from={span} />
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

/**
 * A group's expand-and-collapse button: a chevron that points along the reading direction, and down when open. As in
 * a tree, the right arrow opens a closed group and the left arrow closes an open one (mirrored in right-to-left text).
 */
export function GroupToggle({ expanded, label, onToggle }: GroupToggleProps): React.JSX.Element {
  /** Opens or closes the group from the arrow keys. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>): void => {
    const rtl = event.currentTarget.closest("[dir]")?.getAttribute("dir") === "rtl";
    const opens = event.key === (rtl ? "ArrowLeft" : "ArrowRight");
    const closes = event.key === (rtl ? "ArrowRight" : "ArrowLeft");
    if ((opens && !expanded) || (closes && expanded)) {
      event.preventDefault();
      onToggle();
    }
  };
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-expanded={expanded}
      aria-label={label}
      data-slot="data-table-group-toggle"
      onClick={onToggle}
      onKeyDown={onKeyDown}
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
  /** The data columns, in the header's order. */
  readonly columns: readonly Column<GridTableFeatures, TData>[];
  readonly depth: number;
  /** The treegrid level of the row; none outside a treegrid. */
  readonly level?: number | undefined;
  readonly density: "compact" | "default" | "spacious";
  /** Classes for the whole row, such as a conditional format's tone. */
  readonly rowClassName?: string | undefined;
  /** Classes for one cell, such as a conditional format's tone. */
  readonly cellClassName?: ((columnId: string) => string | undefined) | undefined;
  /** Whether the row starts with a selection cell, and its content. */
  readonly select: boolean;
  readonly leading?: React.ReactNode;
  readonly selected?: boolean | undefined;
}

/** A record's row, its cells rendered by their columns, the first one indented under its group. */
export function RecordRow<TData extends RowData>({
  row,
  columns,
  depth,
  level,
  density,
  rowClassName,
  cellClassName,
  select,
  leading,
  selected,
}: RecordRowProps<TData>): React.JSX.Element {
  // The row's cells in the header's order: every shown column has one.
  const all = row.getAllCells();
  const cells = columns.flatMap((column: Column<GridTableFeatures, TData>): Cell<GridTableFeatures, TData>[] =>
    all.filter((cell: Cell<GridTableFeatures, TData>): boolean => cell.column.id === column.id),
  );
  return (
    <TableRow
      data-row-id={row.id}
      aria-level={level}
      aria-selected={selected}
      data-state={selected === true ? "selected" : undefined}
      className={rowClassName}
    >
      <LeadingCell select={select} density={density}>
        {leading}
      </LeadingCell>
      {cells.map((cell: Cell<GridTableFeatures, TData>, index: number): React.JSX.Element => (
        <TableCell
          key={cell.column.id}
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

/** The props of {@link MoreRow}. */
export interface MoreRowProps {
  readonly colSpan: number;
  readonly depth: number;
  readonly level?: number | undefined;
  readonly label: string;
  readonly density: "compact" | "default" | "spacious";
  readonly onShowMore: () => void;
}

/** Where a page of a group's children ends before they do: a button that shows the next page. */
export function MoreRow({ colSpan, depth, level, label, density, onShowMore }: MoreRowProps): React.JSX.Element {
  return (
    <TableRow data-slot="data-table-more-row" aria-level={level} className="hover:bg-transparent">
      <TableCell colSpan={colSpan} style={indent(depth)} className={DENSITY_CELL_CLASS[density]}>
        <Button variant="ghost" size="xs" onClick={onShowMore}>
          {label}
        </Button>
      </TableCell>
    </TableRow>
  );
}
