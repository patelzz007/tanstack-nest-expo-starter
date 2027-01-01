import { aggregation, DataTable, sorting, totals, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { SAMPLE_CURRENCY, type TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import { balanceColumn, countryColumn, FREE_MEMBERS, getMemberId, memberColumn, statusColumn } from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, countryColumn, statusColumn, balanceColumn];
const FEATURES = [
  sorting(),
  aggregation({
    measures: [
      { column: "status", kind: "category", aggregations: [{ aggregator: "count", label: "Members" }] },
      {
        column: "balance",
        kind: "money",
        currency: SAMPLE_CURRENCY,
        aggregations: [
          { aggregator: "average", label: "Average" },
          { aggregator: "min", label: "Lowest" },
          { aggregator: "max", label: "Highest" },
        ],
      },
    ],
  }),
  totals({ sticky: true }),
];
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "name", desc: false }] };

/**
 * Free example 25: a footer of aggregates under the directory. The grand-total row, which stays in view while the rows
 * scroll, counts the members and gives the average, lowest and highest balance, each worked out exactly in sen.
 */
export function DataTableFree25Example(): React.JSX.Element {
  return (
    <DataTable
      data={FREE_MEMBERS}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Member balances with footer aggregates"
      features={FEATURES}
      initialState={INITIAL_STATE}
      maxHeight={420}
    />
  );
}
