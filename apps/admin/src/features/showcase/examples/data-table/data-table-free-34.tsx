import type { GridPage, GridQuery } from "@repo/contracts";
import { createGridFieldCatalog, createMemoryGridWarnings, gridErr, runGridQuery, type GridResult } from "@repo/ui-kit-logic";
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
  type GridLoadError,
  type GridQueryPort,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { teamMembersDataset, type TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import {
  balanceColumn,
  companyColumn,
  getMemberId,
  memberColumn,
  MEMBER_STATUS_OPTIONS,
  statusColumn,
} from "./data-table-free-members";

/** How many members the pretend server holds. */
export const SERVER_MEMBER_COUNT = 487;
/** How long the pretend server takes to answer, so the table's loading and updating states show. */
export const SERVER_LATENCY_MS = 600;

/** The pretend server's rows: seeded members, held where the browser cannot page them itself. */
const SERVER_ROWS: readonly TeamMemberRow[] = teamMembersDataset.rows({ size: SERVER_MEMBER_COUNT }).toArray();

/** What the server lets a query name, as a real endpoint's field policies would. */
const CATALOG = createGridFieldCatalog<TeamMemberRow>(
  [
    { id: "name", kind: "text", label: "Member", read: (row): string => row.name },
    { id: "company", kind: "text", label: "Company", read: (row): string => row.company },
    {
      id: "status",
      kind: "enum",
      label: "Status",
      read: (row): string => row.status,
      options: MEMBER_STATUS_OPTIONS.map((option): { value: string; label: string } => ({
        value: option.value,
        label: option.label,
      })),
    },
    { id: "balance", kind: "number", label: "Balance", read: (row): number => row.balance },
  ],
  createMemoryGridWarnings(),
);

/** Waits `ms`, or stops early when the query is cancelled. Says whether the wait ran to its end. */
function wait(ms: number, signal: AbortSignal | undefined): Promise<boolean> {
  return new Promise((resolve): void => {
    const timer = setTimeout((): void => {
      resolve(true);
    }, ms);
    signal?.addEventListener("abort", (): void => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

/**
 * A read port over a pretend server: after `latencyMs` it answers one page of the query, filtered, searched and sorted
 * the way an endpoint would (`runGridQuery` plans the query against the field policies first), with the total count.
 * A cancelled query answers `aborted`. An app's real port calls its API instead (see DATA-TABLE.md).
 */
export function membersServer(rows: readonly TeamMemberRow[], latencyMs: number): GridQueryPort<TeamMemberRow> {
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    load: async (query: GridQuery, { signal }): Promise<GridResult<GridPage<TeamMemberRow>, GridLoadError>> => {
      const finished = await wait(latencyMs, signal);
      if (!finished) {
        return gridErr({ code: "aborted", message: "The query was replaced by a newer one" });
      }
      return runGridQuery(rows, query, CATALOG);
    },
  };
}

// TODO(#51 wiring): dataSource() — the wiring track's data-source adapter replaces this hand-written port.
const SOURCE = membersServer(SERVER_ROWS, SERVER_LATENCY_MS);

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
 * Free example 34: a table whose rows come from a server a page at a time. Searching, filtering by status, sorting
 * and moving between pages each send a new query; the server answers after a pause, so the table shows "Loading rows"
 * first and "Updating rows" over the old page after that, and the pager counts every matching member, not just the
 * page.
 */
export function DataTableFree34Example(): React.JSX.Element {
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
          source={SOURCE}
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
