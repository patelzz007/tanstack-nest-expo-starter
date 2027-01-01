import { Spreadsheet } from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import { BUDGET_COLUMNS, BUDGET_LINES, getBudgetLineId, SHEET_LOCALE } from "./spreadsheet-sample";

/**
 * A sheet of cells. Click a cell and move with the arrow keys; drag, or hold Shift, to select a block. Type, press
 * Enter or F2, or double-click to edit; Enter commits and moves down. With no `features` the sheet has the whole
 * preset: ranges, the clipboard, editing, undo, the fill handle, formats, formulas and sheets. The sheet keeps its
 * own document, so a local sheet needs no handler at all.
 */
export function Spreadsheet1Example(): React.JSX.Element {
  return (
    <Spreadsheet
      data={BUDGET_LINES}
      columns={BUDGET_COLUMNS}
      getRowId={getBudgetLineId}
      locale={SHEET_LOCALE}
      height={320}
      aria-label="Budget"
    />
  );
}
