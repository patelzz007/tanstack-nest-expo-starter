import { Spreadsheet } from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import { BUDGET_COLUMNS, getBudgetLineId, savesAfter, SHEET_LOCALE, useBudgetLines } from "./spreadsheet-sample";

/** The sheet asks the API for its first three lines. */
const SHOWN_LINE_COUNT = 3;

/** How long the pretend server takes to save a change. */
export const SAVE_LATENCY_MS = 2000;

/** The pretend server. At module scope: the sheet reads its port on every change. */
const SAVES = savesAfter(SAVE_LATENCY_MS);

/**
 * The sheet saves through its `commandPort`, so an edited cell is marked "Saving" until the server answers. A refusal
 * would roll the cell back and list it with Try again, so the reader always sees what a save will write.
 */
export function SpreadsheetDo2Example(): React.JSX.Element {
  return (
    <Spreadsheet
      source={useBudgetLines()}
      pageSize={SHOWN_LINE_COUNT}
      columns={BUDGET_COLUMNS}
      getRowId={getBudgetLineId}
      commandPort={SAVES}
      locale={SHEET_LOCALE}
      height={180}
      aria-label="Budget"
    />
  );
}
