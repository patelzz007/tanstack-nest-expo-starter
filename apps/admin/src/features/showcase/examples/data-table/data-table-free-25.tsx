import { type TeamMemberRow, TeamMemberRowSchema } from "@repo/contracts/showcase";
import { aggregation, DataTable, sorting, totals, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { useShowcaseDatasetAnalytics } from "@/features/showcase/application/showcase-dataset-source";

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
      // The API aggregates measure fields only, so the members are counted by their balances (every member has one).
      {
        column: "balance",
        kind: "money",
        currency: FREE_CURRENCY,
        aggregations: [
          { aggregator: "count", label: "Members" },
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
  // The API groups, totals and pivots the rows (QUERY /showcase-datasets/:id/analytics); the table draws its answer.
  const members = useShowcaseDatasetAnalytics(FREE_MEMBERS, TeamMemberRowSchema);
  return (
    <DataTable
      analyticsSource={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Member balances with footer aggregates"
      features={FEATURES}
      initialState={INITIAL_STATE}
      maxHeight={420}
    />
  );
}
