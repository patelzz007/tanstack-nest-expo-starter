import { type TeamMemberRow, TeamMemberRowSchema } from "@repo/contracts/showcase";
import {
  aggregateDisplayText,
  aggregateRows,
  ColumnFormatSchema,
  formatAggregateValue,
  gridApplied,
  isRowInSelectionScope,
  type GridCommandPort,
  type GridCommandResult,
  type GridMeasure,
  type GridRowActionCommand,
  type GridRowSelection,
} from "@repo/ui-kit-logic";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  columnPinning,
  columnSizing,
  columnVisibility,
  DataTable,
  exporting,
  pagination,
  ROW_SELECTION_COLUMN_ID,
  rowActions,
  rowSelection,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import * as React from "react";
import { z } from "zod";

import { useShowcaseDatasetRowsForAnalytics } from "@/features/showcase/application/showcase-dataset-source";

import {
  balanceColumn,
  FREE_CURRENCY,
  FREE_LOCALE,
  FREE_MEMBERS,
  getMemberId,
  memberColumn,
  roleColumn,
  statusColumn,
} from "./data-table-free-members";

/** The part of a row the total reads: its id and its balance in whole sen. */
const BalanceRowSchema = z.object({ id: z.string(), balance: z.int() });
/** The balance measure: money in MYR, whose minor unit is the sen (two places). */
const BALANCE: GridMeasure<number> = {
  id: "balance",
  kind: "money",
  unit: { code: FREE_CURRENCY, exponent: 2 },
  read: (sen: number): number => sen,
};
const MYR_FORMAT = ColumnFormatSchema.parse({ type: "currency", currency: FREE_CURRENCY });
/** What a total reads as when it is not a number: an empty sum is nothing at all. */
const TOTAL_WORDS = { empty: "RM 0.00", divisionByZero: "Not available", error: "Not available", invalid: "Not available" };

/** The exact sum of some balances in sen (the aggregation domain, never a float), written in ringgit for `en-MY`. */
export function formatBalanceTotal(balances: readonly number[]): string {
  // One request, so one entry: the sum.
  return aggregateRows(balances, BALANCE, [{ aggregator: "sum" }])
    .map((entry): string =>
      aggregateDisplayText(
        formatAggregateValue(entry.value, { aggregator: entry.aggregator, format: MYR_FORMAT, locale: FREE_LOCALE }),
        TOTAL_WORDS,
      ),
    )
    .join("");
}

/** One balance: its row id and its sen. */
interface RowBalance {
  readonly id: string;
  readonly balance: number;
}

/** The balances of the rows that carry one, as whole sen. */
export function rowBalances(rows: readonly { readonly original: object }[]): RowBalance[] {
  return rows.flatMap((row): RowBalance[] => {
    const parsed = BalanceRowSchema.safeParse(row.original);
    return parsed.success ? [parsed.data] : [];
  });
}

/** The words of the footer: every row's total, and the selected rows' when some are ticked. */
export function balanceFooterText(
  balances: readonly RowBalance[],
  selection: GridRowSelection,
): {
  readonly total: string;
  readonly selected: string | null;
} {
  const picked = balances.filter((row): boolean => isRowInSelectionScope(selection, row.id));
  return {
    total: formatBalanceTotal(balances.map((row): number => row.balance)),
    selected: picked.length === 0 ? null : formatBalanceTotal(picked.map((row): number => row.balance)),
  };
}

/**
 * A footer line under the table with the total balance of every member, and of the ticked ones: the free example's
 * `<tfoot>` total, as an app-side feature (FEATURE-REGISTRY.md, "Write your own feature").
 */
function balanceTotal(): DataTableFeature {
  return {
    id: "balanceTotal",
    requires: [],
    tableFeatures: {},
    slots: {
      footer: (view) => {
        const text = balanceFooterText(rowBalances(view.table.getCoreRowModel().rows), view.runtime.state.rowSelection);
        return (
          <dl className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-b px-3 py-2.5 text-sm">
            {text.selected === null ? null : (
              <div className="flex items-center gap-2">
                <dt className="text-muted-foreground">Selected</dt>
                <dd className="font-medium tabular-nums">{text.selected}</dd>
              </div>
            )}
            <div className="flex items-center gap-2">
              <dt className="text-muted-foreground">Total balance</dt>
              <dd className="font-semibold tabular-nums">{text.total}</dd>
            </div>
          </dl>
        );
      },
    },
  };
}

/** What a row action did to the member `rowId` of `members`, in words, for the status line; nothing for one not listed. */
export function actionMessage(members: readonly TeamMemberRow[], actionId: string, rowId: string): string {
  const member = members.find((candidate): boolean => candidate.id === rowId);
  if (member === undefined) {
    return "";
  }
  switch (actionId) {
    case "remind":
      return `Reminder sent to ${member.name}.`;
    case "remove":
      return `${member.name} was removed from the directory.`;
    default:
      return `Opened ${member.name}'s profile.`;
  }
}

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, roleColumn, statusColumn, balanceColumn];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
  // The tick column is pinned with the member, so the two stay together at the start.
  columnPinning: { start: [ROW_SELECTION_COLUMN_ID, "name"], end: [] },
};

/** The members, the last action's message, and the port the row actions go through. */
function useMemberActions(): {
  readonly members: readonly TeamMemberRow[];
  readonly message: string;
  readonly features: readonly DataTableFeature[];
} {
  // analytics: wired by the analytics track. The footer totals every member, so the rows come whole until the grid
  // asks the API for its totals (QUERY /showcase-datasets/:id/analytics); a member removed here stays on the API.
  const directory = useShowcaseDatasetRowsForAnalytics(FREE_MEMBERS, TeamMemberRowSchema);
  const [removed, setRemoved] = React.useState<ReadonlySet<string>>(new Set());
  const members = React.useMemo(
    (): readonly TeamMemberRow[] => directory.filter((member): boolean => !removed.has(member.id)),
    [directory, removed],
  );
  const [message, setMessage] = React.useState("");
  const [features] = React.useState((): readonly DataTableFeature[] => {
    const port: GridCommandPort<GridRowActionCommand> = {
      execute: async (command): Promise<GridCommandResult> => {
        setMessage(actionMessage(directory, command.actionId, command.rowId));
        if (command.actionId === "remove") {
          setRemoved((current): ReadonlySet<string> => new Set([...current, command.rowId]));
        }
        return Promise.resolve(gridApplied(command.commandId));
      },
    };
    return [
      rowSelection({ rowLabel: (row): string => String(row.getValue("name")) }),
      sorting(),
      columnVisibility(),
      columnSizing(),
      columnPinning(),
      rowActions({
        port,
        rowLabel: (row): string => String(row.getValue("name")),
        actions: [
          { id: "view", label: "View profile" },
          { id: "remind", label: "Send reminder" },
          { id: "remove", label: "Remove", destructive: true },
        ],
      }),
      exporting({ title: "Member balances", formats: ["csv", "xlsx"] }),
      balanceTotal(),
      pagination({ pageSizes: [5, 10, 25] }),
    ];
  });
  return { members, message, features };
}

/**
 * Free example 24: member balances with a total under the table. Tick rows to see their total beside everyone's;
 * each row's menu sends a reminder or removes the member, and the total follows. Columns can be hidden, resized and
 * pinned from their header menus, and the Export menu writes the page, the ticked rows or everyone as CSV or Excel.
 */
export function DataTableFree24Example(): React.JSX.Element {
  const { members, message, features } = useMemberActions();
  return (
    <Card className="w-full gap-0 py-0">
      <CardHeader className="border-b px-4 py-3">
        <CardTitle>Member balances</CardTitle>
        <CardDescription>The total covers every member; tick rows to total them too.</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <DataTable
          data={members}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Member balances"
          features={features}
          initialState={INITIAL_STATE}
        />
        <p role="status" className="min-h-9 px-4 py-2 text-sm text-muted-foreground">
          {message}
        </p>
      </CardContent>
    </Card>
  );
}
