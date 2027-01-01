import { Spreadsheet } from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import { BUDGET_COLUMNS, BUDGET_LINES, getBudgetLineId, SHEET_LOCALE, type BudgetLine } from "./spreadsheet-sample";

const SHOWN_LINE_COUNT = 3;
const LINES: readonly BudgetLine[] = BUDGET_LINES.slice(0, SHOWN_LINE_COUNT);

/** Total is a read-only formula column (`=C1*D1`): it is worked out from Quantity and Unit price, so it follows every edit. */
export function SpreadsheetDo1Example(): React.JSX.Element {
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
