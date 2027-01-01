import { Spreadsheet } from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import { BUDGET_COLUMNS, getBudgetLineId, SHEET_LOCALE, useBudgetLines } from "./spreadsheet-sample";

/** The sheet asks the API for its first three lines. */
const SHOWN_LINE_COUNT = 3;

/** Total is a read-only formula column (`=C1*D1`): it is worked out from Quantity and Unit price, so it follows every edit. */
export function SpreadsheetDo1Example(): React.JSX.Element {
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
