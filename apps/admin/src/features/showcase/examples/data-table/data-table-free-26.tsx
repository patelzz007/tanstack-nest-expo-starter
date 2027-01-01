import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import { aggregation, DataTable, sorting, totals, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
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
];
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "balance", desc: true }] };

/**
 * Free example 26: column aggregates in a card. Under each numeric column the footer gives its average and its range
 * across every member, worked out exactly; the rows open with the largest balance first.
 */
export function DataTableFree26Example(): React.JSX.Element {
  return (
    <Card className="w-full gap-0 py-0">
      <CardHeader className="border-b px-4 py-3">
        <CardTitle>Column aggregates</CardTitle>
        <CardDescription>The average and the range of each numeric column, across every member.</CardDescription>
      </CardHeader>
      {/* TODO(#51 wiring): exporting() adds the original's Export button to this header. */}
      <CardContent className="px-0">
        {/* The analytics view does not bound its own height yet (it ignores maxHeight), so this box scrolls it, and the sticky footer is made opaque. */}
        <div
          role="region"
          aria-label="Column aggregates, scrollable"
          tabIndex={0}
          className="max-h-[400px] overflow-auto [&_[data-slot=table-container]]:overflow-visible [&_tfoot]:bg-muted"
        >
          <DataTable
            data={FREE_MEMBERS}
            columns={COLUMNS}
            getRowId={getMemberId}
            aria-label="Column aggregates"
            features={FEATURES}
            initialState={INITIAL_STATE}
          />
        </div>
      </CardContent>
    </Card>
  );
}
