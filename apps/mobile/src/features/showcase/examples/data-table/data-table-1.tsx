import { DataTable, type DataTableColumn, type DataTableFilter } from "@repo/ui-native/components/data-table";
import * as React from "react";
import { z } from "zod";

import { useShowcaseTable } from "../showcase-table-source";

/** An invoice as this example reads it from the API (`mobile-invoices`), which sorts, filters, searches and pages. */
const INVOICE_ROWS = z.object({
  id: z.string(),
  merchant: z.string(),
  status: z.enum(["paid", "pending", "overdue"]),
  amount: z.string(),
});

type Invoice = z.output<typeof INVOICE_ROWS>;

// Module constants: a new array per render would reset the table's state.
const COLUMNS: readonly DataTableColumn<Invoice>[] = [
  { id: "id", header: "Invoice", width: "sm", value: (row: Invoice): string => row.id },
  { id: "merchant", header: "Merchant", value: (row: Invoice): string => row.merchant },
  { id: "status", header: "Status", width: "sm", value: (row: Invoice): string => row.status },
  { id: "amount", header: "Amount", align: "end", value: (row: Invoice): string => row.amount },
];

const FILTERS: readonly DataTableFilter[] = [
  {
    key: "status",
    label: "Status",
    options: [
      { value: "paid", label: "Paid" },
      { value: "pending", label: "Pending" },
      { value: "overdue", label: "Overdue" },
    ],
  },
];

const PAGE_SIZE = 5;

/** An invoice's id, which the table tracks rows by. */
function invoiceId(row: Invoice): string {
  return row.id;
}

// The API searches the invoice and the merchant, and filters by status: the table sends what the reader asks for.
export function DataTable1Example(): React.JSX.Element {
  const { source, facets } = useShowcaseTable("mobile-invoices", INVOICE_ROWS);
  return (
    <DataTable
      source={source}
      getRowId={invoiceId}
      facets={facets}
      columns={COLUMNS}
      filters={FILTERS}
      searchable
      pageSize={PAGE_SIZE}
      title="Invoices"
      description="Search, filter and page through rows."
    />
  );
}
