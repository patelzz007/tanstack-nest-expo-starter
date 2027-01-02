import type { TeamMemberRow } from "@repo/contracts/showcase";
import { DataTable, pagination, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { balanceColumn, countryColumn, emailColumn, useFreeMembers, getMemberId, nameColumn } from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, emailColumn, countryColumn, balanceColumn];
const FEATURES = [sorting(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/** Free example 1: a directory five members a page, sorted by name from Z to A, with a pager to move and resize pages. */
export function DataTableFree01Example(): React.JSX.Element {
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
