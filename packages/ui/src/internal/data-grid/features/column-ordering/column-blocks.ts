// Column ordering on a table: which block a column is in, the columns of a block in display order, and writing a
// block's new order to the slice that orders it (`columnOrder` for the middle, `columnPinning` for a pinned block).

import type { Column, RowData } from "@tanstack/react-table";

import { hasTableFeature } from "../../grid-columns";
import type { GridRuntime, GridView } from "../../grid-runtime";
import type { GridState } from "../../grid-state";
import type { GridTableFeatures } from "../../grid-types";
import { isColumnVisible, managedColumns } from "../column-visibility/column-list";
import { type GridColumnBlock, inInitialOrder, withSubsetOrder } from "./column-order";

/** The blocks in display order. */
export const GRID_COLUMN_BLOCKS: readonly GridColumnBlock[] = ["start", "center", "end"];

/** The block a column is in; every column is in the middle when nothing can be pinned. */
export function blockOf<TData extends RowData>(column: Column<GridTableFeatures, TData>): GridColumnBlock {
  if (!hasTableFeature(column.table, "columnPinningFeature")) return "center";
  const pinned = column.getIsPinned();
  return pinned === false ? "center" : pinned;
}

/** The managed columns of one block, in display order, hidden ones included. */
export function blockColumns<TData extends RowData>(
  view: GridView<TData>,
  block: GridColumnBlock,
): readonly Column<GridTableFeatures, TData>[] {
  return managedColumns(view.table).filter((column: Column<GridTableFeatures, TData>): boolean => blockOf(column) === block);
}

/** Puts a block's columns in the order of `ids`, a person's change. */
export function applyBlockOrder<TData extends RowData>(
  view: GridView<TData>,
  block: GridColumnBlock,
  ids: readonly string[],
): void {
  const { table, runtime } = view;
  if (block === "center") {
    const all = table.getAllLeafColumns().map((column: Column<GridTableFeatures, TData>): string => column.id);
    runtime.update("columnOrder", [...withSubsetOrder(all, ids)], "user");
    return;
  }
  runtime.update(
    "columnPinning",
    (previous: GridState["columnPinning"]): GridState["columnPinning"] =>
      block === "start"
        ? { ...previous, start: [...withSubsetOrder(previous.start, ids)] }
        : { ...previous, end: [...withSubsetOrder(previous.end, ids)] },
    "user",
  );
}

/** The order slices put back as they were at `initial`, pinned columns kept where they are pinned now. */
export function resetOrder(runtime: GridRuntime, initial: Pick<GridState, "columnOrder" | "columnPinning">): void {
  runtime.update("columnOrder", [...initial.columnOrder], "user");
  runtime.update(
    "columnPinning",
    (previous: GridState["columnPinning"]): GridState["columnPinning"] => ({
      start: [...inInitialOrder(previous.start, initial.columnPinning.start)],
      end: [...inInitialOrder(previous.end, initial.columnPinning.end)],
    }),
    "user",
  );
}

/** The ids of the visible managed columns of a block, in display order: what a person sees side by side. */
export function visibleBlockIds<TData extends RowData>(view: GridView<TData>, block: GridColumnBlock): readonly string[] {
  return blockColumns(view, block)
    .filter(isColumnVisible)
    .map((column: Column<GridTableFeatures, TData>): string => column.id);
}

/** The element id of a grid's Reorder button, which also tells the grid's reading direction. */
export function columnOrderTriggerId(gridId: string): string {
  return `${gridId}-column-order`;
}

/** The reading direction around the grid: the nearest `dir` attribute above its Reorder button, or left to right. */
export function gridDirection(gridId: string): "ltr" | "rtl" {
  const dir = document.getElementById(columnOrderTriggerId(gridId))?.closest("[dir]")?.getAttribute("dir");
  return dir === "rtl" ? "rtl" : "ltr";
}
