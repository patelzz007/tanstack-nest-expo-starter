import type { TeamMemberRow } from "@repo/contracts/showcase";
import { DataTable, pagination, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { balanceColumn, companyColumn, useFreeMembers, getMemberId, memberColumn, roleColumn } from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, companyColumn, roleColumn, balanceColumn];
const FEATURES = [sorting(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/** A line between every column as well as every row: the table's own `className`, nothing else. */
export const CELL_BORDER_CLASS =
  "[&_td]:border-e [&_th]:border-e [&_tr>td:last-child]:border-e-0 [&_tr>th:last-child]:border-e-0";

/** Free example 2: cell borders. Vertical lines between the columns, so a wide row of figures reads like a ledger. */
export function DataTableFree02Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members with cell borders"
      features={FEATURES}
      initialState={INITIAL_STATE}
      className={CELL_BORDER_CLASS}
    />
  );
}
