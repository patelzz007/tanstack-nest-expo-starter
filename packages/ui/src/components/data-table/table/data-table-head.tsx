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

import { alignClassOf, densityHeadClassOf, type GridPinnedEdges, headerSizeStyleOf, placementOf } from "./data-table-cells";
import { DataTableHeaderMenu } from "./data-table-header-menu";

/** The props of `DataTableHead`. */
export interface DataTableHeadProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly slots: readonly GridSlots[];
  readonly edges: GridPinnedEdges | null;
  /** The display position (from 1) of each visible leaf column, by id. */
  readonly columnIndex: ReadonlyMap<string, number>;
  /** Whether the header stays at the top of a scrolling table. */
  readonly sticky: boolean;
  /** Only these header groups are rendered; the virtualiser passes a window. Every group when omitted. */
  readonly headers?: (group: HeaderGroup<GridTableFeatures, TData>) => readonly Header<GridTableFeatures, TData>[];
  /** Cells standing in for the columns outside the window, before and after it. */
  readonly spacer?: { readonly before: number; readonly after: number };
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
}: {
  readonly header: Header<GridTableFeatures, TData>;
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
  return (
    <TableHead
      colSpan={header.colSpan}
      scope={header.subHeaders.length > 0 ? "colgroup" : "col"}
      aria-colindex={colIndex}
      aria-sort={attributes.ariaSort}
      data-column-id={column.id}
      data-pinned={placement.pinned ?? undefined}
      style={{ ...headerSizeStyleOf(header), ...placement.style }}
      className={cn(
        "relative bg-background",
        alignClassOf(column.columnDef.meta?.align),
        densityHeadClassOf(view.runtime.state.density),
        placement.className,
        attributes.className,
      )}
    >
      <div className={cn("flex min-w-0 items-center gap-1", JUSTIFY_CLASS[column.columnDef.meta?.align ?? "start"])}>
        {wrapped}
        {description === undefined ? null : <span className="sr-only">{`, ${description}`}</span>}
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

/** The table's header rows. */
export function DataTableHead<TData extends RowData>(props: DataTableHeadProps<TData>): React.JSX.Element {
  const { view, slots, edges, columnIndex, sticky, headers, spacer } = props;
  return (
    <TableHeader
      data-slot="data-table-header"
      // The whole `thead` sticks, so grouped header rows stay stacked, and the first body row starts right under it.
      className={sticky ? "sticky top-0 z-[2] bg-background" : undefined}
    >
      {view.table.getHeaderGroups().map((group: HeaderGroup<GridTableFeatures, TData>, rowIndex: number): React.JSX.Element => (
        <TableRow key={group.id} aria-rowindex={rowIndex + 1} className="hover:bg-transparent">
          {spacer === undefined || spacer.before === 0 ? null : (
            <th aria-hidden="true" style={{ width: spacer.before, padding: 0 }} />
          )}
          {(headers?.(group) ?? group.headers).map((header: Header<GridTableFeatures, TData>): React.JSX.Element => (
            <DataTableHeadCell
              key={header.id}
              header={header}
              view={view}
              slots={slots}
              edges={edges}
              columnIndex={columnIndex}
            />
          ))}
          {spacer === undefined || spacer.after === 0 ? null : (
            <th aria-hidden="true" style={{ width: spacer.after, padding: 0 }} />
          )}
        </TableRow>
      ))}
    </TableHeader>
  );
}
