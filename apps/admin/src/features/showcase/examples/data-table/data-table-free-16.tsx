import type { TeamMemberRow } from "@repo/contracts/showcase";
import {
  columnPinning,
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
  countryColumn,
  emailColumn,
  useFreeMembers,
  getMemberId,
  joinedColumn,
  memberColumn,
  roleColumn,
  statusColumn,
  teamColumn,
} from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  memberColumn,
  emailColumn,
  companyColumn,
  roleColumn,
  teamColumn,
  countryColumn,
  joinedColumn,
  statusColumn,
  balanceColumn,
];
const FEATURES = [sorting(), columnSizing(), columnPinning(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
  columnPinning: { start: ["name"], end: ["balance"] },
};

/**
 * Free example 16: a wide table whose member column stays at the start and balance at the end while the rest scroll
 * between them. Pin or unpin any column from its header menu; columns resize too.
 */
export function DataTableFree16Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members with pinned columns"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
