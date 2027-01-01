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

/**
 * Every other row tinted, by its place on screen rather than in the data, so the stripes stay even after a sort or a
 * new page: the table's own `className`.
 */
export const STRIPED_CLASS = "[&_tbody_tr:nth-child(even)]:bg-muted/40";

/** Free example 5: striped rows, which help the eye follow a wide row across. */
export function DataTableFree05Example(): React.JSX.Element {
  return (
    <DataTable
      data={FREE_MEMBERS}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members, striped"
      features={FEATURES}
      initialState={INITIAL_STATE}
      className={STRIPED_CLASS}
    />
  );
}
