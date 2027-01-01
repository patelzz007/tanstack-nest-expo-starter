import type { TeamMemberRow } from "@repo/contracts/showcase";
import {
  columnOrdering,
  columnPinning,
  columnSizing,
  columnVisibility,
  DataTable,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  balanceColumn,
  countryColumn,
  emailColumn,
  useFreeMembers,
  getMemberId,
  nameColumn,
  roleColumn,
  statusColumn,
} from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  nameColumn,
  emailColumn,
  roleColumn,
  countryColumn,
  statusColumn,
  balanceColumn,
];
const FEATURES = [
  sorting(),
  columnVisibility(),
  columnOrdering(),
  columnSizing(),
  columnPinning(),
  pagination({ pageSizes: [5, 10, 25] }),
];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * Free example 18: every column control at once. Each header's menu sorts, hides, pins to either side, moves and
 * auto-sizes its column; the edge of a header resizes it; the toolbar shows hidden columns again and reorders them.
 */
export function DataTableFree18Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
