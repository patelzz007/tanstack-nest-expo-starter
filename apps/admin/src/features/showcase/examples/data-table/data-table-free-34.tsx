import { type TeamMemberRow, TeamMemberRowSchema } from "@repo/contracts/showcase";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  columnSizing,
  DataTable,
  filtering,
  globalSearch,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridFilterOption,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import {
  balanceColumn,
  companyColumn,
  getMemberId,
  memberColumn,
  MEMBER_STATUS_OPTIONS,
  statusColumn,
} from "./data-table-free-members";

/** The API's dataset of 487 members: `/showcase-datasets/team-members-487`. */
export const SERVER_MEMBERS = "team-members-487";
/** How many members the server holds. */
export const SERVER_MEMBER_COUNT = 487;

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, companyColumn, statusColumn, balanceColumn];
const FEATURES = [
  globalSearch(),
  filtering({
    columns: {
      status: {
        kind: "select",
        label: "Status",
        options: MEMBER_STATUS_OPTIONS.map(({ value, label }): GridFilterOption => ({ value, label })),
      },
    },
  }),
  sorting({ multi: false }),
  columnSizing(),
  pagination({ pageSizes: [5, 10, 25] }),
];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * Free example 34: a table whose rows come from the API a page at a time. Searching, filtering by status, sorting and
 * moving between pages each send a new grid query, which the API answers with one page and the count of every match,
 * so the pager counts every matching member, not just the page. The server renders the first page into the HTML.
 */
export function DataTableFree34Example(): React.JSX.Element {
  // The read port goes to the table as its `source` (ADR-0034): `@repo/query`'s grid adapter over the dataset's
  // endpoint, with its cache, cancellation and retry.
  const source = useShowcaseDatasetSource(SERVER_MEMBERS, TeamMemberRowSchema);
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Members on the server</CardTitle>
        <CardDescription>
          {`${String(SERVER_MEMBER_COUNT)} members. Search, the status filter, sorting and pages are worked out by the server.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable
          source={source}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Members on the server"
          features={FEATURES}
          initialState={INITIAL_STATE}
        />
      </CardContent>
    </Card>
  );
}
