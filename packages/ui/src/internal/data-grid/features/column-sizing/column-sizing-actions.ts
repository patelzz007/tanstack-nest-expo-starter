// What the column-sizing feature's parts do to a table: resize a header's leaves, auto-size columns from the rendered
// table, and find that table from a part rendered elsewhere (a header menu lives in a portal). The arithmetic is in
// `column-sizing-math.ts` and the measuring in `column-auto-size.ts`; this module joins them to TanStack's table.

import type { Column, Header, RowData, Table } from "@tanstack/react-table";

import { gridVisibleLeafColumns } from "../../grid-columns";
import type { GridTableFeatures } from "../../grid-types";
import { measureGridColumnWidths } from "./column-auto-size";
import { clampGridColumnSize, type GridResizeDirection, type GridResizeLeaf, gridResizedWidths } from "./column-sizing-math";

/** The width and bounds a column takes when its definition gives none. */
export interface GridColumnBounds {
  readonly size: number;
  readonly minSize: number;
  readonly maxSize: number;
}

/** A column's default width and bounds: its definition's, else the feature's. */
export function gridColumnBounds<TData extends RowData>(
  column: Column<GridTableFeatures, TData>,
  fallback: GridColumnBounds,
): GridColumnBounds {
  return {
    size: column.columnDef.size ?? fallback.size,
    minSize: column.columnDef.minSize ?? fallback.minSize,
    maxSize: column.columnDef.maxSize ?? fallback.maxSize,
  };
}

/** The leaves a header resizes, with their widths now and their bounds. */
export function gridResizeLeaves<TData extends RowData>(
  header: Header<GridTableFeatures, TData>,
  fallback: GridColumnBounds,
): readonly GridResizeLeaf[] {
  return header.column
    .getLeafColumns()
    .filter((leaf: Column<GridTableFeatures, TData>): boolean => leaf.getCanResize())
    .map((leaf: Column<GridTableFeatures, TData>): GridResizeLeaf => ({
      id: leaf.id,
      ...gridColumnBounds(leaf, fallback),
      size: leaf.getSize(),
    }));
}

/** Commits new widths, keeping every other column's. */
export function setGridColumnWidths<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  widths: ReadonlyMap<string, number>,
): void {
  // `fromEntries` defines own properties, so a column id such as `__proto__` is a key like any other.
  table.setColumnSizing((old) => ({ ...old, ...Object.fromEntries(widths) }));
}

/** A column's default width inside its bounds: the width it goes back to when reset. */
export function gridResetWidth<TData extends RowData>(
  column: Column<GridTableFeatures, TData>,
  fallback: GridColumnBounds,
): number {
  const bounds = gridColumnBounds(column, fallback);
  return clampGridColumnSize(bounds.size, bounds);
}

/** Moves a header's edge by `delta` pixels (positive grows it) and returns the header's new width. */
export function resizeGridHeader<TData extends RowData>(
  header: Header<GridTableFeatures, TData>,
  delta: number,
  fallback: GridColumnBounds,
): number {
  const widths = gridResizedWidths(gridResizeLeaves(header, fallback), delta);
  setGridColumnWidths(header.column.table, widths);
  return [...widths.values()].reduce((sum: number, width: number): number => sum + width, 0);
}

/**
 * Sets each column to its natural width in `tableElement`, inside its bounds, and returns the widths it set. A column
 * that cannot resize, or has no rendered cell, keeps its width; with no table, nothing changes.
 */
export function autoSizeGridColumns<TData extends RowData>(
  tableElement: HTMLElement | null,
  columns: readonly Column<GridTableFeatures, TData>[],
  fallback: GridColumnBounds,
): ReadonlyMap<string, number> {
  if (tableElement === null) return new Map();
  const resizable = columns.filter((column: Column<GridTableFeatures, TData>): boolean => column.getCanResize());
  const measured = measureGridColumnWidths(
    tableElement,
    resizable.map((column: Column<GridTableFeatures, TData>): string => column.id),
  );
  const widths = new Map(
    resizable.flatMap((column: Column<GridTableFeatures, TData>): readonly (readonly [string, number])[] => {
      const width = measured.get(column.id);
      return width === undefined ? [] : [[column.id, clampGridColumnSize(width, gridColumnBounds(column, fallback))]];
    }),
  );
  const table = columns.at(0)?.table;
  if (table !== undefined && widths.size > 0) setGridColumnWidths(table, widths);
  return widths;
}

/** The id of a column's resize handle in one grid; any text is a valid id, so the column id needs no escaping. */
export function gridResizeHandleId(gridId: string, columnId: string): string {
  return `${gridId}-resize-${columnId}`;
}

/** The grid's `<table>`, found through the first of its resize handles that is rendered. */
export function gridTableElementOf<TData extends RowData>(
  document: Document,
  gridId: string,
  table: Table<GridTableFeatures, TData>,
): HTMLTableElement | null {
  for (const column of table.getAllLeafColumns()) {
    const found = document.getElementById(gridResizeHandleId(gridId, column.id))?.closest("table");
    if (found !== undefined && found !== null) return found;
  }
  return null;
}

/** The direction of the text around `element`: its nearest `dir` attribute, left to right when none says. */
export function gridResizeDirectionOf(element: Element): GridResizeDirection {
  return element.closest("[dir]")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr";
}

/** Fits every visible column of the grid to its content, and returns the widths it set (none when no table is found). */
export function fitAllGridColumns<TData extends RowData>(
  document: Document,
  gridId: string,
  table: Table<GridTableFeatures, TData>,
  fallback: GridColumnBounds,
): ReadonlyMap<string, number> {
  return autoSizeGridColumns(gridTableElementOf(document, gridId, table), gridVisibleLeafColumns(table), fallback);
}

/** Puts every column back to its default width, forgetting the widths a person set. */
export function resetAllGridColumnWidths<TData extends RowData>(table: Table<GridTableFeatures, TData>): void {
  table.resetColumnSizing(true);
}

/** The menu button of the header a resize handle sits in, or `null` when there is none. */
export function gridHeaderMenuButtonOf(handle: Element | null): HTMLElement | null {
  return handle?.parentElement?.querySelector<HTMLElement>('[data-slot="data-table-header-menu"]') ?? null;
}
