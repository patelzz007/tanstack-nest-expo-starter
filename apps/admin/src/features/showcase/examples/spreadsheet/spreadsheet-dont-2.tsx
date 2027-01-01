import { Spreadsheet } from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import { BUDGET_COLUMNS, BUDGET_LINES, getBudgetLineId, SHEET_LOCALE, type BudgetLine } from "./spreadsheet-sample";

const SHOWN_LINE_COUNT = 3;
const LINES: readonly BudgetLine[] = BUDGET_LINES.slice(0, SHOWN_LINE_COUNT);

/**
 * The same grid as a local sheet whose page saves on its own, out of sight: an edit looks like every saved cell, and
 * a failed save leaves nothing on screen to say so.
 */
export function SpreadsheetDont2Example(): React.JSX.Element {
  return (
    <Spreadsheet
      data={LINES}
      columns={BUDGET_COLUMNS}
      getRowId={getBudgetLineId}
      locale={SHEET_LOCALE}
      height={180}
      aria-label="Budget"
    />
  );
}
