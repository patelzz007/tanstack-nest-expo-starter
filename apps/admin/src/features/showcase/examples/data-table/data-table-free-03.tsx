import type { TeamMemberRow } from "@repo/contracts/showcase";
import { DataTable, density, pagination, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { balanceColumn, countryColumn, emailColumn, useFreeMembers, getMemberId, nameColumn } from "./data-table-free-members";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, emailColumn, countryColumn, balanceColumn];
const FEATURES = [density(), sorting(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  density: "compact",
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * Free example 3: dense layout. The table opens in the compact density (shorter rows, tighter padding), and the Density
 * menu switches it back to the default or spacious rows.
 */
export function DataTableFree03Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members, dense"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
