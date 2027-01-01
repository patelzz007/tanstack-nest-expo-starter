import { DataTable, pagination, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import type { TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import { balanceColumn, countryColumn, emailColumn, FREE_MEMBERS, getMemberId, nameColumn } from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, emailColumn, countryColumn, balanceColumn];
const FEATURES = [sorting(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/** Free example 1: a directory five members a page, sorted by name from Z to A, with a pager to move and resize pages. */
export function DataTableFree01Example(): React.JSX.Element {
  return (
    <DataTable
      data={FREE_MEMBERS}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
