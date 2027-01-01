import type { TeamMemberRow } from "@repo/contracts/showcase";
import {
  columnSizing,
  DataTable,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  balanceColumn,
  companyColumn,
  useFreeMembers,
  getMemberId,
  memberColumn,
  roleColumn,
  statusColumn,
} from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  memberColumn,
  companyColumn,
  roleColumn,
  statusColumn,
  balanceColumn,
];
const FEATURES = [sorting(), columnSizing({ minWidth: 90 }), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: 5 } };

/**
 * Free example 15: columns resized by dragging the edge of their header, with the arrow keys on that handle, or from
 * the header menu, which also fits a column, or every column, to its content.
 */
export function DataTableFree15Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members with resizable columns"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
