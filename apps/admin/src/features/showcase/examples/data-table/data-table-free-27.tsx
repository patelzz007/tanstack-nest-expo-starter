import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  columnSizing,
  DataTable,
  sorting,
  virtualization,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { teamMembersDataset, type TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import {
  balanceColumn,
  countryColumn,
  getMemberId,
  memberColumn,
  roleColumn,
  statusColumn,
  teamColumn,
} from "./data-table-free-members";

/** The directory at its largest: 2,000 made-up members, the same every time. */
export const VIRTUAL_MEMBERS: readonly TeamMemberRow[] = teamMembersDataset.rows({ size: 2000 }).toArray();

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  memberColumn,
  roleColumn,
  teamColumn,
  countryColumn,
  statusColumn,
  balanceColumn,
];
const FEATURES = [sorting(), columnSizing(), virtualization({ rows: { overscan: 6 } })];
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "name", desc: false }] };

/**
 * Free example 27: a virtualised directory. Only the rows in view (and a few either side) are mounted, so 2,000
 * members scroll as smoothly as twenty under a header that stays put; sort by any column and drag or arrow-key a
 * header's edge to resize it.
 */
export function DataTableFree27Example(): React.JSX.Element {
  return (
    <Card className="w-full gap-0 py-0">
      <CardHeader className="border-b px-4 py-3">
        <CardTitle>Virtualised directory</CardTitle>
        <CardDescription>{`${VIRTUAL_MEMBERS.length.toLocaleString("en-MY")} members, only the visible rows mounted.`}</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <DataTable
          data={VIRTUAL_MEMBERS}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Virtualised directory"
          features={FEATURES}
          initialState={INITIAL_STATE}
          maxHeight={440}
        />
      </CardContent>
    </Card>
  );
}
