import type { TeamMemberRow } from "@repo/contracts/showcase";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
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
  companyColumn,
  countryColumn,
  emailColumn,
  useFreeMembers,
  getMemberId,
  joinedColumn,
  nameColumn,
  roleColumn,
  statusColumn,
} from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  nameColumn,
  emailColumn,
  roleColumn,
  companyColumn,
  countryColumn,
  statusColumn,
  joinedColumn,
  balanceColumn,
];
const FEATURES = [sorting(), columnVisibility({ headerMenu: false }), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
  columnVisibility: { company: false, joinedAt: false },
};

/**
 * Free example 20: a "Columns" menu in the toolbar that ticks columns on and off, with "Show all" to bring every one
 * back. Company and Joined start hidden; the last visible column cannot be hidden.
 */
export function DataTableFree20Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Members</CardTitle>
        <CardDescription>Pick the columns to show from the Columns menu.</CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable
          source={members}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Members"
          features={FEATURES}
          initialState={INITIAL_STATE}
        />
      </CardContent>
    </Card>
  );
}
