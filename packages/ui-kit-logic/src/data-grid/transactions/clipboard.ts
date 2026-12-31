// The clipboard's domain (spec §5.7 "Clipboard", owner answer 50): what a copy puts on the clipboard, and what a paste
// would write, as a preview the person or the consumer can look at before anything changes. The clipboard text is
// TSV or plain text, already parsed into rows of fields (`string[][]`); this module never reads HTML, and it never
// touches the system clipboard, which is a port at the edge.

import { itemAt } from "../../list/item-at";
import { tileTableEngineClipboardBlock } from "../../spreadsheet/table-engine-clipboard";
import {
  activeGridRange,
  gridRangeBlock,
  gridRangeBounds,
  type GridCellBlock,
  type GridCellSelection,
  type GridRangeBounds,
} from "../selection/cell-selection";
import type { GridSelectionLayout } from "../selection/selection-layout";
import type { GridCommand } from "./commands";
import type { GridCellValue } from "./record-model";

/** The most cells one paste may write (a bound on input, spec §10). */
export const GRID_MAX_PASTE_CELLS = 100_000;

/** What a column makes of pasted text: a value, or why it refuses. */
export type GridPasteValidation =
  | { readonly ok: true; readonly value: GridCellValue }
  | { readonly ok: false; readonly reason: "readonly" | "invalid"; readonly message: string };

/** The consumer's port that turns pasted text into a column's value (a number column parses numbers, and so on). */
export interface GridCellValidator {
  readonly parse: (input: { readonly rowId: string; readonly columnId: string; readonly text: string }) => GridPasteValidation;
}

/** Without a validator, text is pasted as text, and empty text clears the cell. */
const TEXT_VALIDATOR: GridCellValidator = { parse: ({ text }) => ({ ok: true, value: text === "" ? null : text }) };

/** What a paste needs: the parsed clipboard, where it goes, and how to read and check cells. */
export interface GridPasteInput {
  readonly grid: readonly (readonly string[])[];
  readonly layout: GridSelectionLayout;
  readonly target: GridRangeBounds;
  readonly value: (rowId: string, columnId: string) => GridCellValue;
  readonly validator?: GridCellValidator | undefined;
}

/** One cell a paste would change. */
export interface GridPasteChange {
  readonly rowId: string;
  readonly columnId: string;
  readonly text: string;
  readonly previous: GridCellValue;
  readonly value: GridCellValue;
}

/** One cell a paste cannot write, and why. */
export interface GridPasteFailure {
  readonly rowId: string;
  readonly columnId: string;
  readonly text: string;
  readonly reason: "readonly" | "invalid";
  readonly message: string;
}

/** What a paste would do, before it does it. */
export type GridPastePreview =
  | {
      readonly ok: true;
      readonly changes: readonly GridPasteChange[];
      readonly failures: readonly GridPasteFailure[];
      /** Cells the paste covers that already hold the pasted value. */
      readonly unchanged: number;
      /** The region the paste covers, inside the grid. */
      readonly bounds: GridRangeBounds;
      /** How many rows and columns of the pasted block fell past the grid's edge. */
      readonly clipped: { readonly rows: number; readonly columns: number };
    }
  | { readonly ok: false; readonly reason: "empty" }
  | { readonly ok: false; readonly reason: "too-large"; readonly limit: number };

/**
 * The preview of a paste. A paste into one cell writes the whole block from there; into a larger range it repeats the
 * block over the range (a smaller block tiles a larger target; a block larger than the target keeps its own size).
 * Ragged rows are padded with empty fields. What falls past the grid's edge is clipped and counted. Each cell's text
 * goes through the validator; a refusal is a failure in the preview, never a silent skip. A clipboard block, or a region
 * inside the grid, over `GRID_MAX_PASTE_CELLS` cells is refused.
 */
export function previewGridPaste(input: GridPasteInput): GridPastePreview {
  const height = input.grid.length;
  const width = input.grid.reduce((widest, row) => Math.max(widest, row.length), 0);
  if (height === 0 || width === 0) {
    return { ok: false, reason: "empty" };
  }
  if (height * width > GRID_MAX_PASTE_CELLS) {
    return { ok: false, reason: "too-large", limit: GRID_MAX_PASTE_CELLS };
  }
  const { target, layout } = input;
  const single = target.top === target.bottom && target.left === target.right;
  const regionHeight = single ? height : Math.max(height, target.bottom - target.top + 1);
  const regionWidth = single ? width : Math.max(width, target.right - target.left + 1);
  const rowsInside = Math.max(0, Math.min(regionHeight, layout.rowIds.length - target.top));
  const columnsInside = Math.max(0, Math.min(regionWidth, layout.columnIds.length - target.left));
  if (rowsInside * columnsInside > GRID_MAX_PASTE_CELLS) {
    return { ok: false, reason: "too-large", limit: GRID_MAX_PASTE_CELLS };
  }
  const padded = input.grid.map((row) => Array.from({ length: width }, (_, index) => itemAt(row, index, "")));
  const tiled = tileTableEngineClipboardBlock(padded, rowsInside, columnsInside);
  const validator = input.validator ?? TEXT_VALIDATOR;
  const changes: GridPasteChange[] = [];
  const failures: GridPasteFailure[] = [];
  let unchanged = 0;
  tiled.forEach((line, rowOffset): void => {
    const rowId = itemAt(layout.rowIds, target.top + rowOffset, "");
    line.forEach((text, columnOffset): void => {
      const columnId = itemAt(layout.columnIds, target.left + columnOffset, "");
      const parsed = validator.parse({ rowId, columnId, text });
      if (!parsed.ok) {
        failures.push({ rowId, columnId, text, reason: parsed.reason, message: parsed.message });
        return;
      }
      const previous = input.value(rowId, columnId);
      if (previous === parsed.value) {
        unchanged += 1;
        return;
      }
      changes.push({ rowId, columnId, text, previous, value: parsed.value });
    });
  });
  return {
    ok: true,
    changes,
    failures,
    unchanged,
    bounds: { top: target.top, bottom: target.top + rowsInside - 1, left: target.left, right: target.left + columnsInside - 1 },
    clipped: { rows: regionHeight - rowsInside, columns: regionWidth - columnsInside },
  };
}

/**
 * The PasteCells command of a preview: the valid changes (`valid-cells`, the default), or nothing at all when any cell
 * failed (`all-or-nothing`). `null` when there is nothing to write.
 */
export function gridPasteCommand(
  preview: GridPastePreview,
  policy: "valid-cells" | "all-or-nothing" = "valid-cells",
): GridCommand | null {
  if (!preview.ok || preview.changes.length === 0 || (policy === "all-or-nothing" && preview.failures.length > 0)) {
    return null;
  }
  return {
    type: "paste-cells",
    cells: preview.changes.map((change) => ({ rowId: change.rowId, columnId: change.columnId, value: change.value })),
  };
}

/** What a copy gives: the active range's text grid, or a refusal for several ranges (Excel refuses them too). */
export type GridCopyResult =
  | { readonly ok: true; readonly grid: readonly (readonly string[])[]; readonly block: GridCellBlock }
  | { readonly ok: false; readonly reason: "multiple-ranges" };

/** The text grid a copy puts on the clipboard: each cell of the one selected range, as `text` formats it. */
export function copyGridSelection(
  selection: GridCellSelection,
  layout: GridSelectionLayout,
  text: (rowId: string, columnId: string) => string,
): GridCopyResult {
  if (selection.ranges.length > 1) {
    return { ok: false, reason: "multiple-ranges" };
  }
  const block = gridRangeBlock(activeGridRange(selection), layout);
  return { ok: true, block, grid: block.rowIds.map((rowId) => block.columnIds.map((columnId) => text(rowId, columnId))) };
}

/** The ClearCells command of a block: Delete, Backspace, and the second half of a cut. */
export function gridClearCommand(block: GridCellBlock): GridCommand {
  return {
    type: "clear-cells",
    cells: block.rowIds.flatMap((rowId) => block.columnIds.map((columnId) => ({ rowId, columnId }))),
  };
}

/** The bounds of the active range: where a paste goes. */
export function gridPasteTarget(selection: GridCellSelection, layout: GridSelectionLayout): GridRangeBounds {
  return gridRangeBounds(activeGridRange(selection), layout);
}
