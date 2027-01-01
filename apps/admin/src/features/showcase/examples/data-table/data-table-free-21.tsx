import type { GridPage } from "@repo/contracts";
import { gridErr, type GridResult } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  columnOrdering,
  columnPinning,
  columnVisibility,
  DataTable,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridLoadError,
  type GridQueryPort,
  type GridState,
} from "@repo/ui/components/data-table";
import * as React from "react";

import type { TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import {
  balanceColumn,
  countryColumn,
  FREE_MEMBERS,
  getMemberId,
  memberColumn,
  roleColumn,
  statusColumn,
} from "./data-table-free-members";

/**
 * A read port whose answer never comes, so the table stays in its loading state: what a reader sees while a slow
 * server works. When the table moves on (it is shown with its rows, or unmounts), the load ends as cancelled.
 */
export const NEVER_ANSWERS: GridQueryPort<TeamMemberRow> = {
  capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
  load: (_query, { signal }): Promise<GridResult<GridPage<TeamMemberRow>, GridLoadError>> =>
    new Promise((resolve): void => {
      signal?.addEventListener("abort", (): void => {
        resolve(gridErr({ code: "aborted", message: "The load was cancelled" }));
      });
    }),
};

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  memberColumn,
  roleColumn,
  countryColumn,
  statusColumn,
  balanceColumn,
];
const FEATURES = [sorting(), columnVisibility(), columnOrdering(), columnPinning(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * Free example 21: the table while its rows load. It opens loading, with a spinner and "Loading rows" in the body
 * and the table marked busy; the button in the card's header shows the rows, or goes back to loading.
 */
export function DataTableFree21Example(): React.JSX.Element {
  const [loading, setLoading] = React.useState(true);
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Members</CardTitle>
        <CardDescription>{loading ? "Waiting for the server to answer." : "Every member, loaded."}</CardDescription>
        <CardAction>
          <Button
            size="sm"
            variant="outline"
            aria-pressed={loading}
            onClick={(): void => {
              setLoading((current): boolean => !current);
            }}
          >
            {loading ? "Show the rows" : "Show loading"}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {/* A new key remounts the table, so "Show loading" starts from no rows, as a first load does. */}
        <DataTable
          key={loading ? "loading" : "loaded"}
          {...(loading ? { source: NEVER_ANSWERS } : { data: FREE_MEMBERS })}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Members"
          features={FEATURES}
          initialState={INITIAL_STATE}
        />
      </CardContent>
    </Card>
  );
}
