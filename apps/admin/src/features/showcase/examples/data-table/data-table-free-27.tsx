import type { TeamMemberRow } from "@repo/contracts/showcase";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  columnSizing,
  DataTable,
  infiniteScroll,
  sorting,
  virtualization,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  balanceColumn,
  countryColumn,
  getMemberId,
  memberColumn,
  roleColumn,
  statusColumn,
  teamColumn,
  useFreeMembers,
} from "./data-table-free-members";

/** The directory at its largest: 2,000 made-up members. */
export const VIRTUAL_MEMBERS = "team-members-2000";
/** How many members it holds. */
export const VIRTUAL_MEMBER_COUNT = 2000;
/** The rows read at a time: a server page holds at most 1,000, so the directory arrives in four pages as it scrolls. */
const PAGE_SIZE = 500;

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  memberColumn,
  roleColumn,
  teamColumn,
  countryColumn,
  statusColumn,
  balanceColumn,
];
const FEATURES = [sorting(), columnSizing(), infiniteScroll({ margin: 800 }), virtualization({ rows: { overscan: 6 } })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "cursor", cursor: null, pageSize: PAGE_SIZE },
};

/**
 * Free example 27: a virtualised directory. Only the rows in view (and a few either side) are mounted, so 2,000
 * members scroll as smoothly as twenty under a header that stays put; the API sends them 500 at a time as the scroll
 * nears the end of what has arrived, sorted on the server; sort by any column and drag or arrow-key a
 * header's edge to resize it.
 */
export function DataTableFree27Example(): React.JSX.Element {
  const members = useFreeMembers(VIRTUAL_MEMBERS);
  return (
    <Card className="w-full gap-0 py-0">
      <CardHeader className="border-b px-4 py-3">
        <CardTitle>Virtualised directory</CardTitle>
        <CardDescription>{`${VIRTUAL_MEMBER_COUNT.toLocaleString("en-MY")} members, only the visible rows mounted.`}</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <DataTable
          source={members}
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
