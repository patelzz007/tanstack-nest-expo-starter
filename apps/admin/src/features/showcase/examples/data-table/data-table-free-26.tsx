import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  aggregation,
  DataTable,
  exporting,
  sorting,
  totals,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { SAMPLE_CURRENCY, type TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import {
  balanceColumn,
  FREE_MEMBERS,
  getMemberId,
  memberColumn,
  statusColumn,
  transactionsColumn,
} from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, statusColumn, balanceColumn, transactionsColumn];
/** Each numeric column's average, then its range. */
const SPREAD = [
  { aggregator: "average", label: "Average" },
  { aggregator: "min", label: "From" },
  { aggregator: "max", label: "To" },
];
const FEATURES = [
  sorting(),
  aggregation({
    measures: [
      { column: "balance", kind: "money", currency: SAMPLE_CURRENCY, aggregations: SPREAD },
      { column: "transactions", aggregations: SPREAD, format: { type: "number", maximumFractionDigits: 0 } },
    ],
  }),
  totals({ sticky: true, labels: { grandTotal: "All members" } }),
  exporting({ title: "Column aggregates", formats: ["csv", "xlsx"] }),
];
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "balance", desc: true }] };

/**
 * Free example 26: column aggregates in a card. Under each numeric column the footer gives its average and its range
 * across every member, worked out exactly; the rows open with the largest balance first, and the Export menu writes
 * them as CSV or Excel.
 */
export function DataTableFree26Example(): React.JSX.Element {
  return (
    <Card className="w-full gap-0 py-0">
      <CardHeader className="border-b px-4 py-3">
        <CardTitle>Column aggregates</CardTitle>
        <CardDescription>The average and the range of each numeric column, across every member.</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <DataTable
          data={FREE_MEMBERS}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Column aggregates"
          features={FEATURES}
          initialState={INITIAL_STATE}
          maxHeight={400}
        />
      </CardContent>
    </Card>
  );
}
