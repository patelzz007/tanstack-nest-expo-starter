// The navigation half of the keyboard: a resolved command applied to the cell selection. The other commands (edit,
// clear, clipboard, history, fill) go to the editing and transaction side, so this reports that it left them alone.

import {
  advanceGridActiveCell,
  moveGridSelection,
  selectAllGridCells,
  selectGridColumnsOfSelection,
  selectGridRowsOfSelection,
  type GridCellEmptiness,
  type GridCellSelection,
  type GridMotion,
} from "../selection/cell-selection";
import type { GridSelectionLayout } from "../selection/selection-layout";
import type { GridKeyCommand } from "./key-map";

/** What navigation needs from the view: how many rows a page holds, and optionally which cells are empty. */
export interface GridNavigationOptions {
  readonly pageRows: number;
  readonly isEmpty?: GridCellEmptiness | undefined;
}

/** The selection after a command, and whether the command was a navigation one. */
export interface GridNavigationResult {
  readonly handled: boolean;
  readonly selection: GridCellSelection | null;
}

/**
 * Applies a navigation command (a move, a page, Tab or Enter, select all, rows or columns) to the selection. Any other
 * command, or any command while nothing is selected (except select all), leaves it as it is with `handled: false`.
 */
export function navigateGridSelection(
  selection: GridCellSelection | null,
  layout: GridSelectionLayout,
  command: GridKeyCommand,
  options: GridNavigationOptions,
): GridNavigationResult {
  if (command.type === "select-all") {
    return { handled: true, selection: selectAllGridCells(layout, selection?.active ?? null) };
  }
  if (selection === null) {
    return { handled: false, selection };
  }
  if (command.type === "move") {
    return { handled: true, selection: moveGridSelection(selection, layout, command.motion, command.extend, options.isEmpty) };
  }
  if (command.type === "page") {
    const motion: GridMotion = { unit: "page", direction: command.direction, rows: options.pageRows };
    return { handled: true, selection: moveGridSelection(selection, layout, motion, command.extend) };
  }
  if (command.type === "advance") {
    return { handled: true, selection: advanceGridActiveCell(selection, layout, command.direction) };
  }
  if (command.type === "select-rows") {
    return { handled: true, selection: selectGridRowsOfSelection(selection, layout) };
  }
  if (command.type === "select-columns") {
    return { handled: true, selection: selectGridColumnsOfSelection(selection, layout) };
  }
  return { handled: false, selection };
}
