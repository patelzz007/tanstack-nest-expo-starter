import type { GridPage, GridQuery } from "@repo/contracts";
import {
  consoleGridWarnings,
  createGridFieldCatalog,
  gridErr,
  runGridQuery,
  type GridCallOptions,
  type GridFieldCatalog,
  type GridLoadError,
  type GridResult,
} from "@repo/ui-kit-logic";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  DataTable,
  infiniteScroll,
  sorting,
  virtualization,
  type DataTableColumnDef,
  type GridQueryPort,
  type GridState,
} from "@repo/ui/components/data-table";
import * as React from "react";

import { teamMembersDataset, type TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import { balanceColumn, getMemberId, memberColumn, roleColumn, statusColumn } from "./data-table-free-members";

/** The pretend server's members: 200, read a page of 20 at a time. */
export const FEED_MEMBERS: readonly TeamMemberRow[] = teamMembersDataset.rows({ size: 200 }).toArray();
/** How long the pretend server takes to answer, so the reader sees each page arrive. */
export const FEED_LATENCY_MS = 600;
const PAGE_SIZE = 20;

/** The fields the pretend server can sort by, as a server's catalogue lists them. */
const CATALOG: GridFieldCatalog<TeamMemberRow> = createGridFieldCatalog<TeamMemberRow>(
  [
    { id: "name", kind: "text", label: "Member", read: (member: TeamMemberRow): string => member.name },
    { id: "role", kind: "text", label: "Role", read: (member: TeamMemberRow): string => member.role },
    { id: "status", kind: "text", label: "Status", read: (member: TeamMemberRow): string => member.status },
    { id: "balance", kind: "number", label: "Balance", read: (member: TeamMemberRow): number => member.balance },
  ],
  consoleGridWarnings,
);

/** Waits `ms` milliseconds, or less when `signal` aborts first. */
function wait(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve): void => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", (): void => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * A read port over `rows` that answers each cursor page after `latencyMs`, sorted as the query asks: a pretend server
 * for the example. A cancelled query answers `aborted`, and the grid drops it.
 */
export function createMemberFeed(rows: readonly TeamMemberRow[], latencyMs: number): GridQueryPort<TeamMemberRow> {
  return {
    capabilities: { sorting: true, filtering: false, search: false, grouping: false, totals: true },
    load: async (query: GridQuery, options: GridCallOptions): Promise<GridResult<GridPage<TeamMemberRow>, GridLoadError>> => {
      await wait(latencyMs, options.signal);
      return options.signal?.aborted === true
        ? gridErr({ code: "aborted", message: "The query was replaced." })
        : runGridQuery(rows, query, CATALOG);
    },
  };
}

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, roleColumn, statusColumn, balanceColumn];
const FEATURES = [sorting(), infiniteScroll({ margin: 240 }), virtualization()];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "cursor", cursor: null, pageSize: PAGE_SIZE },
};

/** The props of {@link DataTableFree28Example}: the pretend server's latency, for tests. */
export interface DataTableFree28ExampleProps {
  readonly latencyMs?: number;
}

/**
 * Free example 28: infinite scroll. The table reads 20 members at a time from a pretend server and appends the next 20
 * as you near the end of the scroll box (or press "Load more"), until all 200 are in; a new sort starts again from
 * the first page.
 */
export function DataTableFree28Example({ latencyMs = FEED_LATENCY_MS }: DataTableFree28ExampleProps): React.JSX.Element {
  // TODO(#51 wiring): dataSource() over @repo/query replaces this hand-written port.
  const [source] = React.useState((): GridQueryPort<TeamMemberRow> => createMemberFeed(FEED_MEMBERS, latencyMs));
  return (
    <Card className="w-full gap-0 py-0">
      <CardHeader className="border-b px-4 py-3">
        <CardTitle>Member feed</CardTitle>
        <CardDescription>20 members a page from a pretend server, loaded as you scroll.</CardDescription>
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
