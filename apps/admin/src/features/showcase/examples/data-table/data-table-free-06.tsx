import type { TeamMemberRow } from "@repo/contracts/showcase";
import { DataTable, pagination, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { countryColumn, emailColumn, useFreeMembers, getMemberId, joinedColumn, nameColumn } from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, emailColumn, countryColumn, joinedColumn];
const FEATURES = [sorting(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/** Free example 6: auto width. The table is as wide as its content, not as its container, and the frame follows it. */
export function DataTableFree06Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <div className="w-fit max-w-full">
      <DataTable
        source={members}
        columns={COLUMNS}
        getRowId={getMemberId}
        aria-label="Team members, auto width"
        features={FEATURES}
        initialState={INITIAL_STATE}
        className="w-auto"
      />
    </div>
  );
}
