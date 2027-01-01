import { Spreadsheet, type SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
import type * as React from "react";
import { z } from "zod";

import { RINGGIT, SHEET_LOCALE } from "./spreadsheet-sample";

/** One line of a quote. A figure may be a number or a formula (text starting with `=`). */
const quoteLineSchema = z.object({
  id: z.string().min(1),
  item: z.string(),
  quantity: z.union([z.number(), z.string()]),
  unitPrice: z.union([z.number(), z.string()]),
  total: z.union([z.number(), z.string()]),
});

type QuoteLine = z.output<typeof quoteLineSchema>;

// Column A is the item, B the quantity, C the unit price, D the total. Each total multiplies its own row's B and C;
// the last rows add the totals up and work out the service tax.
export const QUOTE_LINES: readonly QuoteLine[] = quoteLineSchema.array().parse([
  { id: "q-1", item: "Laptops", quantity: 4, unitPrice: 5450, total: "=B1*C1" },
  { id: "q-2", item: "Monitors", quantity: 8, unitPrice: 1320, total: "=B2*C2" },
  { id: "q-3", item: "Docking stations", quantity: 4, unitPrice: 860, total: "=B3*C3" },
  { id: "q-4", item: "Cables", quantity: 12, unitPrice: 45, total: "" },
  { id: "q-5", item: "Subtotal", quantity: "=SUM(B1:B4)", unitPrice: "", total: "=SUM(D1:D4)" },
  { id: "q-6", item: "SST (8%)", quantity: "", unitPrice: "", total: "=ROUND(D5*0.08, 2)" },
  { id: "q-7", item: "Grand total", quantity: "", unitPrice: "", total: "=D5+D6" },
]);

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
  return (
    <Spreadsheet
      data={QUOTE_LINES}
      columns={COLUMNS}
      getRowId={getQuoteLineId}
      sheetName="Quote"
      locale={SHEET_LOCALE}
      height={320}
      aria-label="Quote"
    />
  );
}
