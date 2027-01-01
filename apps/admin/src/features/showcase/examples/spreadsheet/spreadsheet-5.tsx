import { QuoteLineRowSchema, type QuoteLineRow } from "@repo/contracts/showcase";
import { Spreadsheet, type SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import { useShowcaseSheetRows } from "@/features/showcase/application/showcase-sheet-rows";

import { RINGGIT, SHEET_LOCALE } from "./spreadsheet-sample";

type QuoteLine = QuoteLineRow;

/** The quote's dataset in the API: seven lines, the last three adding the totals up with formulas. */
export const QUOTE_DATASET = "quote-lines";

/** How many lines the quote holds. */
const QUOTE_LINE_COUNT = 7;

// Column A is the item, B the quantity, C the unit price, D the total. Each total multiplies its own row's B and C;
// the last rows add the totals up and work out the service tax. Those formulas name rows by position, so the quote is
// read once, in the API's order, and never reordered: it offers no sort or filter.

/** A quote line's stable id. */
function getQuoteLineId(line: QuoteLine): string {
  return line.id;
}

/** Every figure column holds formulas; the money columns are written in ringgit. Read once, at mount. */
const COLUMNS: readonly SpreadsheetColumn<QuoteLine>[] = [
  { id: "item", header: "Item", accessor: (line) => line.item, type: "text", width: 180 },
  { id: "quantity", header: "Quantity", accessor: (line) => line.quantity, formulas: true, width: 110 },
  { id: "unitPrice", header: "Unit price", accessor: (line) => line.unitPrice, formulas: true, format: RINGGIT, width: 130 },
  { id: "total", header: "Total", accessor: (line) => line.total, formulas: true, format: RINGGIT, width: 150 },
];

/**
 * A quote worked out with formulas. Columns are lettered and rows numbered, and the formula bar shows the active
 * cell's address and its formula. The Cables total is empty: select D3 and drag the fill handle down one row, and the
 * formula moves its references to `=B4*C4`. Change a quantity and every total that depends on it follows.
 */
export function Spreadsheet5Example(): React.JSX.Element {
  const lines = useShowcaseSheetRows(QUOTE_DATASET, QuoteLineRowSchema, QUOTE_LINE_COUNT);
  return (
    <Spreadsheet
      data={lines}
      columns={COLUMNS}
      getRowId={getQuoteLineId}
      sheetName="Quote"
      locale={SHEET_LOCALE}
      height={320}
      aria-label="Quote"
    />
  );
}
