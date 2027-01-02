import { QuoteLineRowSchema, type QuoteLineRow } from "@repo/contracts/showcase";
import { Spreadsheet, type SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import { useShowcaseWorkbookCommands, useShowcaseWorkbookSheet } from "@/features/showcase/application/showcase-workbook-sheet";

import { RINGGIT, SHEET_LOCALE } from "./spreadsheet-sample";

type QuoteLine = QuoteLineRow;

/** The quote's dataset in the API: its workbook's one sheet of seven lines, the last three adding the totals up. */
export const QUOTE_DATASET = "quote-lines";
/** The quote's sheet in the dataset's workbook. */
const QUOTE_SHEET = "quote";

// Column A is the item, B the quantity, C the unit price, D the total. Each total multiplies its own row's B and C;
// the last rows add the totals up and work out the service tax. Those formulas name rows by position, so the sheet
// reads the workbook's sheet in its order, never reordered: it offers no sort or filter. Each cell typed (a formula as
// its text) is saved to the API's workbook.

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
  const source = useShowcaseWorkbookSheet(QUOTE_DATASET, QUOTE_SHEET, QuoteLineRowSchema);
  const saves = useShowcaseWorkbookCommands(QUOTE_DATASET, QUOTE_SHEET);
  return (
    <Spreadsheet
      source={source}
      commandPort={saves}
      columns={COLUMNS}
      getRowId={getQuoteLineId}
      sheetName="Quote"
      locale={SHEET_LOCALE}
      height={320}
      aria-label="Quote"
    />
  );
}
