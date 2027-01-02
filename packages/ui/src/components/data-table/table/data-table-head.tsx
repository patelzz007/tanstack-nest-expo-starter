"use client";
"use no memo";
// ADR-0037: this module reads TanStack's builder methods during render, so the React Compiler must not cache them.

// The header rows of the DataTable: one row per header group, each cell placed like its column's body cells, with the
// features' header parts (the sort button, the resize handle, the column menu). `aria-colindex` counts the visible
// leaf columns in display order, so it stays right after ordering, hiding, pinning and column windowing (audit D2).

import { TableHead, TableHeader, TableRow } from "@repo/ui/components/table";
import {
  gridColumnLabel,
  type GridHeaderAttributes,
  type GridSlots,
  type GridTableFeatures,
  type GridView,
} from "@repo/ui/internal/data-grid";
import { cn } from "@repo/ui/lib/utils";
import { flexRender, type Header, type HeaderGroup, type RowData } from "@tanstack/react-table";
import * as React from "react";

import {
  alignClassOf,
  CELL_FOCUS_CLASS,
  columnBordersOf,
  columnBorderSideOf,
  densityHeadClassOf,
  type GridColumnBorders,
  type GridPinnedEdges,
  HEAD_CELL_CLASS,
  headBorderClassOf,
  headerSizeStyleOf,
  placementOf,
} from "./data-table-cells";
import { DataTableHeaderMenu } from "./data-table-header-menu";
import type { DataTableColumnWindow, DataTableHeaderBlocks, DataTableWindowHeader } from "./data-table-windows";

/** The props of `DataTableHead`. */
export interface DataTableHeadProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly slots: readonly GridSlots[];
  readonly edges: GridPinnedEdges | null;
  /** The display position (from 1) of each visible leaf column, by id. */
  readonly columnIndex: ReadonlyMap<string, number>;
  /** Whether the header stays at the top of a scrolling table. */
  readonly sticky: boolean;
  /** The virtualiser's column window: only its headers are mounted, between spacers. Every header when omitted. */
  readonly columnWindow?: DataTableColumnWindow<TData> | undefined;
  /** Whether every column divides from the next (DataTable's `hasBorder`). */
  readonly hasBorder?: boolean;
}

const JUSTIFY_CLASS = { start: "justify-start", center: "justify-center", end: "justify-end" } satisfies Record<string, string>;

/** Every feature's attributes for a header cell, merged; the first `ariaSort` wins. */
function headerAttributesOf<TData extends RowData>(
  slots: readonly GridSlots[],
  header: Header<GridTableFeatures, TData>,
  view: GridView<TData>,
): GridHeaderAttributes {
  return slots.reduce<GridHeaderAttributes>((all: GridHeaderAttributes, slot: GridSlots): GridHeaderAttributes => {
    const part = slot.headerAttributes?.(header, view);
    if (part === undefined) return all;
    const ariaSort = all.ariaSort ?? part.ariaSort;
    return { ...(ariaSort === undefined ? {} : { ariaSort }), className: cn(all.className, part.className) };
  }, {});
}

/** One header cell. */
function DataTableHeadCell<TData extends RowData>({
  header,
  view,
  slots,
  edges,
  columnIndex,
  colSpan,
  borders,
}: {
  readonly header: Header<GridTableFeatures, TData>;
  readonly borders: GridColumnBorders | null;
  /** The header's span: all its columns, or only those a column window mounts. */
  readonly colSpan: number;
  readonly view: GridView<TData>;
  readonly slots: readonly GridSlots[];
  readonly edges: GridPinnedEdges | null;
  readonly columnIndex: ReadonlyMap<string, number>;
}): React.JSX.Element {
  const { column } = header;
  const colIndex = header
    .getLeafHeaders()
    .map((leaf: Header<GridTableFeatures, TData>): number | undefined => columnIndex.get(leaf.column.id))
    .find((index: number | undefined): boolean => index !== undefined);
  const placement = placementOf(column, edges, true);
  const attributes = headerAttributesOf(slots, header, view);
  const label = header.isPlaceholder ? null : flexRender(column.columnDef.header, header.getContext());
  const wrapped = header.isPlaceholder
    ? null
    : slots.reduce<React.ReactNode>(
        (node: React.ReactNode, slot: GridSlots): React.ReactNode => slot.wrapHeaderLabel?.(node, header, view) ?? node,
        label,
      );
  const description = column.columnDef.meta?.description;
  const border = columnBorderSideOf(header, borders);
  // The header is named by its label, its sort state, its description and its marks alone, never by the names of the
  // controls beside them (a resize handle, a group's toggle, the menu button), which keep their names for themselves.
  const labelId = React.useId();
  return (
    <TableHead
      colSpan={colSpan}
      aria-labelledby={header.isPlaceholder ? undefined : labelId}
      scope={header.subHeaders.length > 0 ? "colgroup" : "col"}
      aria-colindex={colIndex}
      aria-sort={attributes.ariaSort}
      data-column-id={column.id}
      data-pinned={placement.pinned ?? undefined}
      data-column-border={border ?? undefined}
      // A header cut by the column window takes its width from the table's columns, not from its full span.
      style={{ ...(colSpan === header.colSpan ? headerSizeStyleOf(header) : {}), ...placement.style }}
      className={cn(
        "group/head",
        HEAD_CELL_CLASS,
        CELL_FOCUS_CLASS,
        alignClassOf(column.columnDef.meta?.align),
        densityHeadClassOf(view.runtime.state.density),
        placement.className,
        headBorderClassOf(header, borders),
        attributes.className,
      )}
    >
      <div className={cn("flex min-w-0 items-center gap-1", JUSTIFY_CLASS[column.columnDef.meta?.align ?? "start"])}>
        {header.isPlaceholder ? null : (
          <span id={labelId} className="contents">
            {wrapped}
            {description === undefined ? null : <span className="sr-only">{`, ${description}`}</span>}
            {slots.map((slot: GridSlots, index: number): React.ReactNode => (
              <React.Fragment key={index}>{slot.headerMark?.(header, view)}</React.Fragment>
            ))}
          </span>
        )}
        {slots.map((slot: GridSlots, index: number): React.ReactNode =>
          header.isPlaceholder ? null : <React.Fragment key={index}>{slot.headerEnd?.(header, view)}</React.Fragment>,
        )}
        {header.isPlaceholder ? null : (
          <DataTableHeaderMenu
            label={view.runtime.labels.columnMenu(gridColumnLabel(column))}
            groups={menuGroupsOf(slots, header, view)}
          />
        )}
      </div>
    </TableHead>
  );
}

/** Each feature's header-menu items for one header, leaving out the features with none for it. */
function menuGroupsOf<TData extends RowData>(
  slots: readonly GridSlots[],
  header: Header<GridTableFeatures, TData>,
  view: GridView<TData>,
): readonly React.ReactNode[] {
  return slots.flatMap((slot: GridSlots): readonly React.ReactNode[] => {
    const items = slot.headerMenuItems?.(header, view);
    return items === undefined || items === null || items === false ? [] : [items];
  });
}

/** A header row's cells: every header, or the column window's blocks around its spacers. */
function headerCellsOf<TData extends RowData>(
  group: HeaderGroup<GridTableFeatures, TData>,
  depth: number,
  columnWindow: DataTableColumnWindow<TData> | undefined,
): { readonly blocks: DataTableHeaderBlocks<TData>; readonly before: number; readonly after: number } {
  if (columnWindow === undefined) {
    const all = group.headers.map((header: Header<GridTableFeatures, TData>) => ({ header, colSpan: header.colSpan }));
    return { blocks: { start: [], center: all, end: [] }, before: 0, after: 0 };
  }
  return { blocks: columnWindow.headers(depth), before: columnWindow.before, after: columnWindow.after };
}

/** The table's header rows. */
export function DataTableHead<TData extends RowData>(props: DataTableHeadProps<TData>): React.JSX.Element {
  const { view, slots, edges, columnIndex, sticky, columnWindow } = props;
  const borders = props.hasBorder === true ? columnBordersOf(view.table, edges) : null;
  /** Renders one block's header cells. */
  const cells = (headers: readonly DataTableWindowHeader<TData>[]): readonly React.JSX.Element[] =>
    headers.map(({ header, colSpan }: DataTableWindowHeader<TData>): React.JSX.Element => (
      <DataTableHeadCell
        key={header.id}
        header={header}
        view={view}
        slots={slots}
        edges={edges}
        columnIndex={columnIndex}
        colSpan={colSpan}
        borders={borders}
      />
    ));
  return (
    <TableHeader
      data-slot="data-table-header"
      // The whole `thead` sticks, so grouped header rows stay stacked, and the first body row starts right under it.
      className={sticky ? "sticky top-0 z-[2] bg-(--data-table-head)" : undefined}
    >
      {view.table.getHeaderGroups().map((group: HeaderGroup<GridTableFeatures, TData>, depth: number): React.JSX.Element => {
        const { blocks, before, after } = headerCellsOf(group, depth, columnWindow);
        return (
          <TableRow key={group.id} aria-rowindex={depth + 1} className="hover:bg-transparent">
            {cells(blocks.start)}
            {before === 0 ? null : <td aria-hidden="true" data-slot="data-table-spacer" className="p-0" />}
            {cells(blocks.center)}
            {after === 0 ? null : <td aria-hidden="true" data-slot="data-table-spacer" className="p-0" />}
            {cells(blocks.end)}
          </TableRow>
        );
      })}
    </TableHeader>
  );
}
