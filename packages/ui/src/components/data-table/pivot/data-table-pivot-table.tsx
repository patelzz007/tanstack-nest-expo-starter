"use client";

// The pivot cross-tab: row groups down the side, column groups across nested headers, one cell per value and
// aggregation, and row, column and grand totals. Every cell is the domain's aggregate of its own records, written
// exactly. A table this shape cannot rely on `scope` alone, so every data cell names its row header, every column
// header above it and its measure header through `headers`. Groups on either axis open and close with a toggle, and
// columns past the limit are never dropped silently: a "more columns" column holds them, and a note says so.

import {
  type ColumnFormat,
  type GroupKey,
  groupPathId,
  type PivotAxisNode,
  type PivotCell,
  type PivotMeasureColumn,
  type PivotResult,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import type { AggregationLabels } from "@repo/ui/internal/data-grid/features/aggregation/aggregation-labels";
import type { PivotLabels } from "@repo/ui/internal/data-grid/features/pivoting/pivot-labels";
import { cn } from "@repo/ui/lib/utils";
import { ChevronRight } from "lucide-react";
import * as React from "react";

import { AggregateValueText } from "../analytics/aggregate-values";
import { DENSITY_CELL_CLASS } from "../analytics/analytics-rows";

/** The props of {@link DataTablePivotTable}. */
export interface DataTablePivotTableProps {
  readonly result: PivotResult;
  /** A field's name, such as "Region". */
  readonly fieldLabel: (fieldId: string) => string;
  /** A measure's name, such as "Sum of Amount". */
  readonly measureLabel: (measure: PivotMeasureColumn) => string;
  /** The format of each value, by value id. */
  readonly formats: ReadonlyMap<string, ColumnFormat | undefined>;
  readonly labels: PivotLabels;
  readonly aggregationLabels: AggregationLabels;
  readonly locale: string;
  readonly density: "compact" | "default" | "spacious";
  readonly onToggleRow: (id: string) => void;
  readonly onToggleColumn: (id: string) => void;
  readonly caption?: React.ReactNode;
}

/** One column slot: a column leaf, the columns past the limit, the row totals, or every record when nothing pivots. */
type Slot =
  | { readonly kind: "leaf"; readonly node: PivotAxisNode }
  | { readonly kind: "overflow" }
  | { readonly kind: "total" }
  | { readonly kind: "all" };

/** No slot is left blank. */
const NOTHING_BLANK: ReadonlySet<Slot["kind"]> = new Set();

/** The row-totals slot of the all-records row is the grand total. */
const GRAND_ONLY: ReadonlySet<Slot["kind"]> = new Set(["total"]);

/** In the column-totals row, the row-totals slot, or the one slot when nothing pivots, is the grand total. */
const GRAND_IN_FOOTER: ReadonlySet<Slot["kind"]> = new Set(["total", "all"]);

/** A group key as a person reads it. */
function keyText(key: GroupKey, labels: PivotLabels): string {
  switch (key.kind) {
    case "null":
      return labels.noValue;
    case "empty":
      return labels.blank;
    case "value":
      return key.value;
  }
}

/** How many shown leaf columns a column node spans. */
function spanOf(node: PivotAxisNode, shown: ReadonlySet<string>): number {
  return shown.has(node.id) ? 1 : node.children.reduce((sum, child) => sum + spanOf(child, shown), 0);
}

/** The column nodes drawn at `depth`: under open groups only, and spanning a shown column. */
function nodesAtDepth(nodes: readonly PivotAxisNode[], depth: number, shown: ReadonlySet<string>): PivotAxisNode[] {
  return nodes.flatMap((node): PivotAxisNode[] => {
    if (spanOf(node, shown) === 0) {
      return [];
    }
    if (node.depth === depth) {
      return [node];
    }
    return node.collapsed ? [] : nodesAtDepth(node.children, depth, shown);
  });
}

/** Whether an axis node can open or close: it has a level below it. */
function canToggle(node: PivotAxisNode, levels: number): boolean {
  return node.depth < levels - 1;
}

/** An axis group's toggle. */
function AxisToggle({
  node,
  name,
  labels,
  onToggle,
}: {
  readonly node: PivotAxisNode;
  readonly name: string;
  readonly labels: PivotLabels;
  readonly onToggle: (id: string) => void;
}): React.JSX.Element {
  const expanded = !node.collapsed;
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-expanded={expanded}
      aria-label={expanded ? labels.collapse(name) : labels.expand(name)}
      data-slot="data-table-pivot-toggle"
      onClick={() => onToggle(node.id)}
    >
      <ChevronRight
        aria-hidden="true"
        className={cn("motion-safe:transition-transform motion-safe:duration-200", expanded ? "rotate-90" : "rtl:-scale-x-100")}
      />
    </Button>
  );
}

/**
 * A group id as a piece of an element id: URI-encoded, so it holds no whitespace (an id must not, and `headers` splits
 * on it) and two different ids never meet.
 */
function headerToken(id: string): string {
  return encodeURIComponent(id);
}

/** The pivot cross-tab. */
export function DataTablePivotTable(props: DataTablePivotTableProps): React.JSX.Element {
  const { result, fieldLabel, measureLabel, formats, labels, aggregationLabels, locale, density } = props;
  const base = React.useId();
  const rowLevels = result.config.rows.length;
  const columnLevels = result.config.columns.length;
  const { totals } = result.config;
  const measures = result.measures;
  const shown = new Set(result.columns.leaves.map((leaf) => leaf.id));
  const cellClass = DENSITY_CELL_CLASS[density];

  const overflowSlots: Slot[] = result.truncation === null ? [] : [{ kind: "overflow" }];
  const totalSlots: Slot[] = totals.rows ? [{ kind: "total" }] : [];
  const slots: Slot[] =
    columnLevels === 0
      ? [{ kind: "all" }]
      : [...result.columns.leaves.map((node): Slot => ({ kind: "leaf", node })), ...overflowSlots, ...totalSlots];

  // Header ids: a column node's, the overflow's and the total's, then each slot's measure headers. A node's id is made
  // from its group keys, which may hold spaces ("East Coast"); an id must not, as a cell's `headers` is a
  // space-separated list, so each is URI-encoded: no whitespace, and still one id per node.
  const columnHeaderId = (id: string): string => `${base}-c-${headerToken(id)}`;
  const overflowId = `${base}-overflow`;
  const totalId = `${base}-total`;
  const measureHeaderId = (slot: number, measure: number): string => `${base}-m-${String(slot)}-${String(measure)}`;
  const rowHeaderId = (id: string | null): string => `${base}-r-${id === null ? "all" : headerToken(id)}`;

  /** The ids of a column node and every group above it. */
  const columnPathIds = (node: PivotAxisNode): string[] =>
    node.path.map((_, index) => columnHeaderId(groupPathId(node.path.slice(0, index + 1))));
  /** The ids of a slot's column headers. */
  const slotHeaderIds = (slot: Slot): string[] => {
    switch (slot.kind) {
      case "leaf":
        return columnPathIds(slot.node);
      case "overflow":
        return [overflowId];
      case "total":
        return [totalId];
      case "all":
        return [];
    }
  };
  /** A slot's cell for one row. */
  const cellOf = (rowId: string | null, slot: Slot, measure: PivotMeasureColumn): PivotCell => {
    switch (slot.kind) {
      case "leaf":
        return result.cell(rowId, slot.node.id, measure.value, measure.aggregator);
      case "overflow":
        return result.overflow(rowId, measure.value, measure.aggregator);
      case "total":
      case "all":
        return result.cell(rowId, null, measure.value, measure.aggregator);
    }
  };

  /**
   * The data cells of one row; `rowHeaders` are the ids of its row header and the groups above it, and the slots of
   * `blank` kinds stay empty (the grand total, when it is off).
   */
  const dataCells = (
    rowId: string | null,
    rowHeaders: readonly string[],
    blank: ReadonlySet<Slot["kind"]>,
  ): React.JSX.Element[] =>
    slots.flatMap((slot, slotIndex) =>
      measures.map((measure, measureIndex): React.JSX.Element => {
        const key = `${String(slotIndex)}-${String(measureIndex)}`;
        const headers = [...rowHeaders, ...slotHeaderIds(slot), measureHeaderId(slotIndex, measureIndex)].join(" ");
        if (blank.has(slot.kind)) {
          return <TableCell key={key} headers={headers} className={cellClass} />;
        }
        const cell = cellOf(rowId, slot, measure);
        return (
          <TableCell
            key={key}
            headers={headers}
            data-slot="data-table-pivot-cell"
            data-records={cell.rowCount}
            className={cn("text-end", cellClass, slot.kind !== "leaf" && slot.kind !== "all" && "bg-muted/30 font-medium")}
          >
            <AggregateValueText
              value={cell.value}
              aggregator={measure.aggregator}
              format={formats.get(measure.value)}
              labels={aggregationLabels}
              locale={locale}
            />
          </TableCell>
        );
      }),
    );

  /** The body rows of the row nodes, depth first, with the ids of the row headers above each. */
  const bodyRows = (nodes: readonly PivotAxisNode[], above: readonly string[]): React.JSX.Element[] =>
    nodes.flatMap((node): React.JSX.Element[] => {
      const name = keyText(node.key, labels);
      const id = rowHeaderId(node.id);
      const open = !node.collapsed && node.children.length > 0;
      const row = (
        <TableRow
          key={node.id}
          data-slot="data-table-pivot-row"
          data-level={node.depth + 1}
          className={cn(open && "font-medium")}
        >
          <TableHead
            id={id}
            scope="row"
            className={cn("h-auto font-medium", cellClass)}
            style={node.depth === 0 ? undefined : { paddingInlineStart: `${String(node.depth * 1.25 + 0.5)}rem` }}
          >
            <span className="flex items-center gap-1.5">
              {canToggle(node, rowLevels) ? (
                <AxisToggle
                  node={node}
                  name={`${fieldLabel(node.field)}: ${name}`}
                  labels={labels}
                  onToggle={props.onToggleRow}
                />
              ) : null}
              <span className="truncate">{name}</span>
            </span>
          </TableHead>
          {dataCells(node.id, [...above, id], NOTHING_BLANK)}
        </TableRow>
      );
      return open ? [row, ...bodyRows(node.children, [...above, id])] : [row];
    });

  const headerRowCount = columnLevels + 1;
  const rowNames = result.config.rows.map((dimension) => fieldLabel(dimension.field));
  const columnNames = result.config.columns.map((dimension) => fieldLabel(dimension.field));
  const corner = (
    <TableHead rowSpan={headerRowCount} scope="col" className={cn("h-auto align-bottom", cellClass)}>
      {rowNames.length === 0 ? labels.rows : rowNames.join(" / ")}
    </TableHead>
  );

  return (
    <Table
      data-slot="data-table-pivot"
      aria-label={props.caption === undefined ? labels.caption(rowNames, columnNames) : undefined}
    >
      {props.caption === undefined ? null : <TableCaption>{props.caption}</TableCaption>}
      <TableHeader>
        {Array.from({ length: columnLevels }, (_, depth): React.JSX.Element => (
          <TableRow key={`depth-${String(depth)}`}>
            {depth === 0 ? corner : null}
            {nodesAtDepth(result.columns.nodes, depth, shown).map((node): React.JSX.Element => {
              const name = keyText(node.key, labels);
              const leaf = node.collapsed || node.children.length === 0;
              return (
                <TableHead
                  key={node.id}
                  id={columnHeaderId(node.id)}
                  scope="colgroup"
                  colSpan={spanOf(node, shown) * measures.length}
                  rowSpan={leaf ? columnLevels - depth : 1}
                  className={cn("h-auto text-center", cellClass)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {canToggle(node, columnLevels) ? (
                      <AxisToggle
                        node={node}
                        name={`${fieldLabel(node.field)}: ${name}`}
                        labels={labels}
                        onToggle={props.onToggleColumn}
                      />
                    ) : null}
                    {name}
                  </span>
                </TableHead>
              );
            })}
            {depth === 0 && result.truncation !== null ? (
              <TableHead
                id={overflowId}
                scope="colgroup"
                colSpan={measures.length}
                rowSpan={columnLevels}
                data-slot="data-table-pivot-overflow"
                className={cn("h-auto text-center", cellClass)}
              >
                {labels.otherColumns(result.truncation.hiddenColumns)}
              </TableHead>
            ) : null}
            {depth === 0 && totals.rows ? (
              <TableHead
                id={totalId}
                scope="colgroup"
                colSpan={measures.length}
                rowSpan={columnLevels}
                className={cn("h-auto text-center", cellClass)}
              >
                {labels.total}
              </TableHead>
            ) : null}
          </TableRow>
        ))}
        <TableRow>
          {columnLevels === 0 ? corner : null}
          {slots.flatMap((_, slotIndex) =>
            measures.map((measure, measureIndex): React.JSX.Element => (
              <TableHead
                key={`${String(slotIndex)}-${String(measureIndex)}`}
                id={measureHeaderId(slotIndex, measureIndex)}
                scope="col"
                className={cn("h-auto text-end text-xs font-normal text-muted-foreground", cellClass)}
              >
                {measureLabel(measure)}
              </TableHead>
            )),
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rowLevels === 0 ? (
          <TableRow data-slot="data-table-pivot-row">
            <TableHead id={rowHeaderId(null)} scope="row" className={cn("h-auto font-medium", cellClass)}>
              {labels.allRecords}
            </TableHead>
            {dataCells(null, [rowHeaderId(null)], totals.grand ? NOTHING_BLANK : GRAND_ONLY)}
          </TableRow>
        ) : (
          bodyRows(result.rows.nodes, [])
        )}
      </TableBody>
      {rowLevels > 0 && totals.columns ? (
        <TableFooter>
          <TableRow data-slot="data-table-pivot-total-row">
            <TableHead id={rowHeaderId("total")} scope="row" className={cn("h-auto font-semibold", cellClass)}>
              {labels.total}
            </TableHead>
            {dataCells(null, [rowHeaderId("total")], totals.grand ? NOTHING_BLANK : GRAND_IN_FOOTER)}
          </TableRow>
        </TableFooter>
      ) : null}
    </Table>
  );
}
