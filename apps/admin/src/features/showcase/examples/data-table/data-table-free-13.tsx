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

import {
  balanceColumn,
  countryColumn,
  useFreeMembers,
  getMemberId,
  memberColumn,
  roleColumn,
  statusColumn,
} from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  memberColumn,
  roleColumn,
  countryColumn,
  statusColumn,
  balanceColumn,
];
const FEATURES = [sorting(), columnOrdering({ headerMenu: false }), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: 5 } };

/**
 * Free example 13: columns put in a new order by dragging their handles in the toolbar's Reorder panel, with a pointer,
 * a finger or the keyboard (Space lifts, the arrows move, Space drops, Escape cancels).
 */
export function DataTableFree13Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members with draggable columns"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
