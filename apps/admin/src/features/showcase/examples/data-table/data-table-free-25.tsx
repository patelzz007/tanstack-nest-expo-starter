import { type TeamMemberRow, TeamMemberRowSchema } from "@repo/contracts/showcase";
import { aggregation, DataTable, sorting, totals, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { useShowcaseDatasetRowsForAnalytics } from "@/features/showcase/application/showcase-dataset-source";

import {
  balanceColumn,
  countryColumn,
  FREE_CURRENCY,
  FREE_MEMBERS,
  getMemberId,
  memberColumn,
  statusColumn,
} from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, countryColumn, statusColumn, balanceColumn];
const FEATURES = [
  sorting(),
  aggregation({
    measures: [
      { column: "status", kind: "category", aggregations: [{ aggregator: "count", label: "Members" }] },
      {
        column: "balance",
        kind: "money",
        currency: FREE_CURRENCY,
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
  // analytics: wired by the analytics track. The footer's aggregates run over every row, so the rows come whole until
  // the grid asks the API for its totals (QUERY /showcase-datasets/:id/analytics).
  const members = useShowcaseDatasetRowsForAnalytics(FREE_MEMBERS, TeamMemberRowSchema);
  return (
    <DataTable
      data={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Member balances with footer aggregates"
      features={FEATURES}
      initialState={INITIAL_STATE}
      maxHeight={420}
    />
  );
}
