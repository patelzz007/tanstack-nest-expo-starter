import { Spreadsheet, type SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
import type * as React from "react";
import { z } from "zod";

import { RINGGIT, SHEET_LOCALE } from "./spreadsheet-sample";

// The total is stored and writable here, so it goes stale the moment Quantity or Unit price changes, and a reader
// can type a total that no longer matches the row.
const storedLineSchema = z.object({
  id: z.string().min(1),
  item: z.string(),
  quantity: z.number().int().nonnegative(),
  unitPrice: z.number().nonnegative(),
  total: z.number().nonnegative(),
});

export type StoredLine = z.output<typeof storedLineSchema>;

const LINES: readonly StoredLine[] = storedLineSchema.array().parse([
  { id: "b-1", item: "Laptops", quantity: 4, unitPrice: 5450, total: 21_800 },
  { id: "b-2", item: "Monitors", quantity: 8, unitPrice: 1320, total: 10_560 },
  { id: "b-3", item: "Design tool seats", quantity: 6, unitPrice: 640, total: 3840 },
]);

/** A stored line's stable id. */
function getLineId(line: StoredLine): string {
  return line.id;
}

/** Every column writable, the total among them. */
const COLUMNS: readonly SpreadsheetColumn<StoredLine>[] = [
  { id: "item", header: "Item", accessor: (line) => line.item, type: "text", width: 200 },
  { id: "quantity", header: "Quantity", accessor: (line) => line.quantity, type: "number", width: 100 },
  { id: "unitPrice", header: "Unit price", accessor: (line) => line.unitPrice, type: "number", format: RINGGIT, width: 130 },
  { id: "total", header: "Total", accessor: (line) => line.total, type: "number", format: RINGGIT, width: 140 },
];

/** A stored, writable total: change a quantity and the total beside it is wrong. */
export function SpreadsheetDont1Example(): React.JSX.Element {
  return (
    <Spreadsheet data={LINES} columns={COLUMNS} getRowId={getLineId} locale={SHEET_LOCALE} height={180} aria-label="Budget" />
  );
}
