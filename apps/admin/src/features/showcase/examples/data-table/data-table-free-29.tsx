import {
  columnSizing,
  DataTable,
  pagination,
  rowPinning,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import type { TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import {
  balanceColumn,
  FREE_MEMBERS,
  getMemberId,
  memberColumn,
  roleColumn,
  statusColumn,
  teamColumn,
} from "./data-table-free-members";

/** The member the example opens with pinned to the top: the first by name. */
const PINNED_AT_START: string[] = FREE_MEMBERS.toSorted((left, right): number => left.name.localeCompare(right.name, "en"))
  .slice(0, 1)
  .map((member): string => member.id);

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, roleColumn, teamColumn, statusColumn, balanceColumn];
const FEATURES = [
  sorting(),
  columnSizing(),
  rowPinning({ rowLabel: (row): string => String(row.getValue("name")) }),
  pagination({ pageSizes: [10, 25] }),
];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "balance", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
  rowPinning: { top: PINNED_AT_START, bottom: [] },
};

/**
 * Free example 29: row pinning. Each row's pin menu keeps it at the top or the bottom of the table, above or below the
 * others, while they sort and page; one member opens pinned to the top.
 */
export function DataTableFree29Example(): React.JSX.Element {
  return (
    <DataTable
      data={FREE_MEMBERS}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Members with pinned rows"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
