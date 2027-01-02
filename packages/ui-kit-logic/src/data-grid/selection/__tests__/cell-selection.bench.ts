// Benchmarks of selection (answer 46, spec §5.11 "selection update: no full-dataset rerender"): the layout of 100,000
// rows by 100 columns, selecting everything and extending a range, the check a virtual window of 50 × 20 cells makes,
// and selecting every matching row of a query. Results in packages/ui/docs/data-grid/PERFORMANCE.md.

import { describe } from "vite-plus/test";

import { benchmark } from "../../../../test/data-grid/bench-fixtures";
import {
  extendGridSelection,
  gridCellAt,
  gridSelectionCellCount,
  isGridCellSelected,
  selectAllGridCells,
  selectGridCell,
  type GridCellRef,
  type GridCellSelection,
} from "../cell-selection";
import { createGridSelectionLayout, type GridSelectionLayout } from "../selection-layout";
import {
  createSelectionScope,
  selectAllMatchingInScope,
  setSelectionScopeRows,
  toggleSelectionScopeRow,
} from "../selection-scope";

const ROWS = 100_000;
const COLUMNS = 100;
const rowIds = Array.from({ length: ROWS }, (_, index: number): string => `r${String(index)}`);
const columnIds = Array.from({ length: COLUMNS }, (_, index: number): string => `c${String(index)}`);

/** The cell at a position the layout has; the benchmark's positions always exist. */
function cellAt(layout: GridSelectionLayout, row: number, column: number): GridCellRef {
  const found = gridCellAt(layout, row, column);
  if (found === null) throw new Error(`no cell at ${String(row)}, ${String(column)}`);
  return found;
}

describe("selection, 100,000 rows × 100 columns", () => {
  const layout = createGridSelectionLayout({ rowIds, columnIds, pinnedStartColumnCount: 1 });
  const range: GridCellSelection = extendGridSelection(selectGridCell(cellAt(layout, 10, 2)), layout, cellAt(layout, 90_000, 80));

  benchmark(
    "build the layout (index every row and column id)",
    () => void createGridSelectionLayout({ rowIds, columnIds }),
    ROWS,
  );
  benchmark(
    "select all, and count the cells",
    () => void gridSelectionCellCount(selectAllGridCells(layout, null) ?? range, layout),
    ROWS,
  );
  benchmark("extend a range by Shift+click", () => void extendGridSelection(range, layout, cellAt(layout, 99_999, 99)), ROWS);
  benchmark(
    "mark a visible window of 50 × 20 cells",
    () => {
      for (let row = 50_000; row < 50_050; row += 1) {
        for (let column = 0; column < 20; column += 1) isGridCellSelected(range, layout, row, column);
      }
    },
    ROWS,
  );
  benchmark(
    "select all matching, then exclude 1,000 rows and toggle one",
    () => {
      const all = selectAllMatchingInScope(createSelectionScope("query"), { total: 1_000_000, loadedRowCount: 100 });
      toggleSelectionScopeRow(setSelectionScopeRows(all, rowIds.slice(0, 1000), false), "r5000");
    },
    ROWS,
  );
});
