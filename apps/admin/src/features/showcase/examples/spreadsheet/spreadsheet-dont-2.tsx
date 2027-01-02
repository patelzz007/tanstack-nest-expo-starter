import { Spreadsheet } from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import { BUDGET_COLUMNS, getBudgetLineId, SHEET_LOCALE, useBudgetLines } from "./spreadsheet-sample";

/** The sheet asks the API for its first three lines. */
const SHOWN_LINE_COUNT = 3;

/**
 * The same grid as a local sheet whose page saves on its own, out of sight: an edit looks like every saved cell, and
 * a failed save leaves nothing on screen to say so.
 */
export function SpreadsheetDont2Example(): React.JSX.Element {
  return (
    <Spreadsheet
      source={useBudgetLines()}
      pageSize={SHOWN_LINE_COUNT}
      columns={BUDGET_COLUMNS}
      getRowId={getBudgetLineId}
      locale={SHEET_LOCALE}
      height={180}
      aria-label="Budget"
    />
  );
}
