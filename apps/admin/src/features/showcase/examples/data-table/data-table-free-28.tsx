import type { TeamMemberRow } from "@repo/contracts/showcase";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  DataTable,
  infiniteScroll,
  sorting,
  virtualization,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { balanceColumn, getMemberId, memberColumn, roleColumn, statusColumn, useFreeMembers } from "./data-table-free-members";

/** The feed's dataset: 200 members, read a page of 20 at a time. */
export const FEED_MEMBERS = "team-members-200";
const PAGE_SIZE = 20;

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, roleColumn, statusColumn, balanceColumn];
const FEATURES = [sorting(), infiniteScroll({ margin: 240 }), virtualization()];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "cursor", cursor: null, pageSize: PAGE_SIZE },
};

/**
 * Free example 28: infinite scroll. The table reads 20 members at a time from the API, a cursor page each, and appends
 * the next 20 as you near the end of the scroll box (or press "Load more"), until all 200 are in; a new sort starts
 * again from the first page.
 */
export function DataTableFree28Example(): React.JSX.Element {
  const source = useFreeMembers(FEED_MEMBERS);
  return (
    <Card className="w-full gap-0 py-0">
      <CardHeader className="border-b px-4 py-3">
        <CardTitle>Member feed</CardTitle>
        <CardDescription>20 members a page from the server, loaded as you scroll.</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <DataTable
          source={source}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Member feed"
          features={FEATURES}
          initialState={INITIAL_STATE}
          maxHeight={400}
        />
      </CardContent>
    </Card>
  );
}
