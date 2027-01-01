import { DataTable, pagination, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import type { TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import {
  balanceColumn,
  countryColumn,
  FREE_MEMBERS,
  getMemberId,
  joinedColumn,
  memberColumn,
  roleColumn,
  statusColumn,
} from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  memberColumn,
  roleColumn,
  countryColumn,
  statusColumn,
  joinedColumn,
  balanceColumn,
];
const FEATURES = [sorting(), pagination({ pageSizes: [10, 25, 50] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
};

/**
 * Free example 17: ten members a page in a box 24rem high. The rows scroll inside the box and the header stays at its
 * top, so the column names are always in view; `maxHeight` is all it takes.
 */
export function DataTableFree17Example(): React.JSX.Element {
  return (
    <DataTable
      data={FREE_MEMBERS}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members"
      features={FEATURES}
      initialState={INITIAL_STATE}
      maxHeight="24rem"
    />
  );
}
