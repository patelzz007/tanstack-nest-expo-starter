import { StoredLineRowSchema, type StoredLineRow } from "@repo/contracts/showcase";
import { Spreadsheet, type SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { RINGGIT, SHEET_LOCALE } from "./spreadsheet-sample";

// The total is stored and writable here, so it goes stale the moment Quantity or Unit price changes, and a reader
// can type a total that no longer matches the row. The lines come from the API (`stored-lines`).

export type StoredLine = StoredLineRow;

/** The stored lines' dataset in the API. */
export const STORED_DATASET = "stored-lines";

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
    <Spreadsheet
      source={useShowcaseDatasetSource(STORED_DATASET, StoredLineRowSchema)}
      columns={COLUMNS}
      getRowId={getLineId}
      locale={SHEET_LOCALE}
      height={180}
      aria-label="Budget"
    />
  );
}
