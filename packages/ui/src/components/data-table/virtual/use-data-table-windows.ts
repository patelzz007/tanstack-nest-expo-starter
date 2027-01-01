"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The DataTable's windows (ADR-0048): the scrolling rows, and optionally the scrolling columns, that the viewport
// shows, from two core virtualizers. Both are always created, so the hooks run in the same order whatever the
// features; without the virtualisation feature they are disabled and the table renders everything.

import { type CoreVirtualizerInput, useCoreVirtualizer, virtualSpacers } from "@repo/ui/hooks/use-core-virtualizer";
import {
  type GridDensity,
  type GridTableFeatures,
  gridVisibleCells,
  gridVisibleLeafColumns,
  hasTableFeature,
  type GridSlots,
  type VirtualizationConfig,
} from "@repo/ui/internal/data-grid";
import type { Cell, Column, Header, HeaderGroup, Row, RowData, Table } from "@tanstack/react-table";
import { defaultRangeExtractor, type Range, type VirtualItem } from "@tanstack/react-virtual";
import * as React from "react";

import type { DataTableColumnWindow, DataTableRowWindow, DataTableWindowHeader } from "../table/data-table-windows";

/** A row's height before it is measured, by density. */
const ESTIMATE_BY_DENSITY = { compact: 33, default: 41, spacious: 53 } satisfies Record<GridDensity, number>;

/** The scrolling rows: the middle section when rows are pinned, every row otherwise. */
export function scrollingRowsOf<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
): readonly Row<GridTableFeatures, TData>[] {
  return hasTableFeature(table, "rowPinningFeature") ? table.getCenterRows() : table.getRowModel().rows;
}

/** The scrolling columns: the middle block when columns are pinned, every visible column otherwise. */
function scrollingColumnsOf<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
): readonly Column<GridTableFeatures, TData>[] {
  return hasTableFeature(table, "columnPinningFeature") ? table.getCenterVisibleLeafColumns() : gridVisibleLeafColumns(table);
}

/** A row's cells in its three column blocks. */
function cellBlocksOf<TData extends RowData>(
  row: Row<GridTableFeatures, TData>,
): {
  readonly start: readonly Cell<GridTableFeatures, TData>[];
  readonly center: readonly Cell<GridTableFeatures, TData>[];
  readonly end: readonly Cell<GridTableFeatures, TData>[];
} {
  if (!hasTableFeature(row.table, "columnPinningFeature")) return { start: [], center: gridVisibleCells(row), end: [] };
  return { start: row.getStartVisibleCells(), center: row.getCenterVisibleCells(), end: row.getEndVisibleCells() };
}

/** The scrolling rows the window's items stand for, each with its index among them. */
export function windowRowsOf<TData extends RowData>(
  items: readonly VirtualItem[],
  rows: readonly Row<GridTableFeatures, TData>[],
): DataTableRowWindow<TData>["rows"] {
  return items.flatMap((item: VirtualItem) => {
    const row = rows.at(item.index);
    return row === undefined ? [] : [{ row, index: item.index }];
  });
}

/** The width of the column at `index`, before it is mounted. */
export function sizeAt<TData extends RowData>(columns: readonly Column<GridTableFeatures, TData>[], index: number): number {
  return columns.at(index)?.getSize() ?? 0;
}

/** The key of the item at `index`: its id, so a measured row keeps its size when the rows are re-sorted. */
export function keyAt(items: readonly { readonly id: string }[], index: number): string {
  return items.at(index)?.id ?? String(index);
}

/** A header group's headers in one block, each spanning only its columns inside `inWindow` (all when `null`). */
export function windowHeadersOf<TData extends RowData>(
  group: HeaderGroup<GridTableFeatures, TData> | undefined,
  inWindow: ReadonlySet<string> | null,
): readonly DataTableWindowHeader<TData>[] {
  return (group?.headers ?? []).flatMap((header: Header<GridTableFeatures, TData>): readonly DataTableWindowHeader<TData>[] => {
    if (inWindow === null) return [{ header, colSpan: header.colSpan }];
    const span = header
      .getLeafHeaders()
      .filter(
        (leaf: Header<GridTableFeatures, TData>): boolean => leaf.subHeaders.length === 0 && inWindow.has(leaf.column.id),
      ).length;
    return span === 0 ? [] : [{ header, colSpan: span }];
  });
}

/**
 * The indices a window mounts: the ones in view with their overscan, widened to reach each of `kept` (a dragged row),
 * so the mounted rows stay one run and the spacers before and after it stay true.
 */
export function keptRange(range: Range, kept: readonly number[]): number[] {
  const indices = defaultRangeExtractor(range);
  if (kept.length === 0) return indices;
  const start = Math.min(...indices, ...kept);
  const end = Math.max(...indices, ...kept);
  return Array.from({ length: end - start + 1 }, (_, offset: number): number => start + offset);
}

/** The ids of the rows the features ask a window to keep mounted. */
function keptRowIdsOf<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  slots: readonly GridSlots[],
): readonly string[] {
  return slots.flatMap((slot: GridSlots): readonly string[] => slot.keepMounted?.rowIds(table) ?? []);
}

/** The rows the features ask a window to keep mounted, rendering the table again whenever they change. */
export function useKeptRows<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  slots: readonly GridSlots[],
): readonly string[] {
  /** Listens to every feature that keeps rows. */
  const subscribe = (listener: () => void): (() => void) => {
    const stops = slots.flatMap((slot: GridSlots): readonly (() => void)[] =>
      slot.keepMounted === undefined ? [] : [slot.keepMounted.subscribe(table, listener)],
    );
    return (): void => {
      for (const stop of stops) stop();
    };
  };
  /** The kept rows as one comparable value. */
  const snapshot = (): string => JSON.stringify(keptRowIdsOf(table, slots));
  React.useSyncExternalStore(subscribe, snapshot, snapshot);
  return keptRowIdsOf(table, slots);
}

/** The two windows of a table, or `undefined` for an axis the table does not window. */
export interface DataTableWindows<TData extends RowData> {
  readonly rowWindow: DataTableRowWindow<TData> | undefined;
  readonly columnWindow: DataTableColumnWindow<TData> | undefined;
  /** Scrolls a scrolling row into view by its index, so it mounts. */
  readonly scrollToIndex: (index: number) => void;
  /** Scrolls a scrolling column into view by its id, so it mounts; nothing for a pinned column or no column window. */
  readonly scrollToColumn: (columnId: string) => void;
}

/** Whether the viewport's text runs right to left, so the column window counts from the right. */
function isRtlOf(element: HTMLElement | null): boolean {
  return element?.closest("[dir]")?.getAttribute("dir") === "rtl";
}

/** Tells `listener` of every change to a `dir` attribute in the document. */
function subscribeToDirection(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"], subtree: true });
  return (): void => observer.disconnect();
}

/** A server render has no viewport: it counts from the start, as the first client render does. */
function serverIsRtl(): boolean {
  return false;
}

/**
 * Whether `viewport`'s text runs right to left. The viewport is not mounted on the first render; as an external store,
 * the direction is checked again once it is, and the table renders again if it differs, so the column window never
 * counts from the wrong side even when nothing else renders the table. It also follows a page that changes `dir`.
 */
export function useViewportIsRtl(viewport: React.RefObject<HTMLElement | null>): boolean {
  return React.useSyncExternalStore(subscribeToDirection, (): boolean => isRtlOf(viewport.current), serverIsRtl);
}

/** The windows of the table in `viewport`, as `config` asks (none without the virtualisation feature). */
export function useDataTableWindows<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  density: GridDensity,
  viewport: React.RefObject<HTMLDivElement | null>,
  config: VirtualizationConfig | undefined,
  kept: readonly string[],
): DataTableWindows<TData> {
  const rows = scrollingRowsOf(table);
  const columns = scrollingColumnsOf(table);
  const rowConfig = config?.rows ?? null;
  const columnConfig = config?.columns ?? null;
  const height = config?.height ?? 0;
  const width = config?.width ?? 0;
  const estimate = rowConfig?.estimateSize ?? ESTIMATE_BY_DENSITY[density];
  const getScrollElement = (): HTMLDivElement | null => viewport.current;
  // Found once a render, not on every scroll; nothing to look for when no row is kept.
  const keptIndices =
    kept.length === 0
      ? []
      : rows.flatMap((row: Row<GridTableFeatures, TData>, index: number): readonly number[] =>
          kept.includes(row.id) ? [index] : [],
        );
  const isRtl = useViewportIsRtl(viewport);

  const rowInput: CoreVirtualizerInput<HTMLTableSectionElement> = {
    count: rows.length,
    enabled: rowConfig !== null,
    getScrollElement,
    estimateSize: (): number => estimate,
    overscan: rowConfig === null ? 0 : rowConfig.overscan,
    getItemKey: (index: number): string => keyAt(rows, index),
    rangeExtractor: (range: Range): number[] => keptRange(range, keptIndices),
    initialRect: { width, height },
  };
  const rowVirtualizer = useCoreVirtualizer(rowInput);

  const columnInput: CoreVirtualizerInput<HTMLTableCellElement> = {
    count: columns.length,
    enabled: columnConfig !== null,
    horizontal: true,
    isRtl,
    getScrollElement,
    // Only a column window estimates, and the virtualisation feature registers column sizing for it.
    estimateSize: (index: number): number => sizeAt(columns, index),
    overscan: columnConfig === null ? 0 : columnConfig.overscan,
    getItemKey: (index: number): string => keyAt(columns, index),
    initialRect: { width, height },
  };
  const columnVirtualizer = useCoreVirtualizer(columnInput);

  const rowItems = rowVirtualizer.getVirtualItems();
  const rowSpacers = virtualSpacers(rowItems, rowVirtualizer.getTotalSize());
  const rowWindow: DataTableRowWindow<TData> | undefined =
    rowConfig === null
      ? undefined
      : {
          rows: windowRowsOf(rowItems, rows),
          before: rowSpacers.leading,
          after: rowSpacers.trailing,
          measure: (node: HTMLTableSectionElement | null): void => rowVirtualizer.measureElement(node),
        };

  const columnItems = columnVirtualizer.getVirtualItems();
  const firstColumn = columnItems.at(0)?.index ?? 0;
  const lastColumn = columnItems.at(-1)?.index ?? -1;
  const inWindow = new Set(columns.slice(firstColumn, lastColumn + 1).map((column) => column.id));
  const columnSpacers = virtualSpacers(columnItems, columnVirtualizer.getTotalSize());
  const pinned = hasTableFeature(table, "columnPinningFeature");
  const columnWindow: DataTableColumnWindow<TData> | undefined =
    columnConfig === null
      ? undefined
      : {
          cells: (row: Row<GridTableFeatures, TData>) => {
            const blocks = cellBlocksOf(row);
            return { ...blocks, center: blocks.center.slice(firstColumn, lastColumn + 1) };
          },
          headers: (depth: number) => ({
            start: pinned ? windowHeadersOf(table.getStartHeaderGroups().at(depth), null) : [],
            center: windowHeadersOf((pinned ? table.getCenterHeaderGroups() : table.getHeaderGroups()).at(depth), inWindow),
            end: pinned ? windowHeadersOf(table.getEndHeaderGroups().at(depth), null) : [],
          }),
          before: columnSpacers.leading,
          after: columnSpacers.trailing,
        };

  return {
    rowWindow,
    columnWindow,
    scrollToIndex: (index: number): void => rowVirtualizer.scrollToIndex(index, { align: "auto" }),
    scrollToColumn: (columnId: string): void => {
      const index = columns.findIndex((column: Column<GridTableFeatures, TData>): boolean => column.id === columnId);
      if (columnConfig !== null && index !== -1) columnVirtualizer.scrollToIndex(index, { align: "auto" });
    },
  };
}
