import type { TeamMemberRow } from "@repo/contracts/showcase";
import {
  columnOrdering,
  DataTable,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { companyColumn, useFreeMembers, getMemberId, nameColumn, roleColumn, statusColumn } from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  { ...nameColumn, header: "Staff", meta: { label: "Staff" } },
  companyColumn,
  { ...roleColumn, header: "Occupation", meta: { label: "Occupation" } },
  statusColumn,
];
const FEATURES = [sorting(), columnOrdering(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * Free example 12: columns moved left or right from each header's menu, or in the toolbar's Reorder panel, which also
 * puts the order back as it started.
 */
export function DataTableFree12Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Staff with movable columns"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
