import type { GridMatch } from "@repo/contracts";
import { type TeamMemberRow, TeamMemberRowSchema } from "@repo/contracts/showcase";
import {
  aggregateDisplayText,
  aggregateRows,
  ColumnFormatSchema,
  formatAggregateValue,
  type GridCommandBase,
  type GridCommandPort,
  type GridMeasure,
  type GridRowSelection,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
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
  type RowAction,
} from "@repo/ui/components/data-table";
import * as React from "react";

import {
  figureKey,
  type ShowcaseDatasetFigure,
  type ShowcaseRowWrite,
  useShowcaseDatasetExport,
  useShowcaseDatasetFigures,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";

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
import { matchWith, recordOf } from "./data-table-scenario-parts";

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

/** The balances in sen, summed by the API. */
const BALANCE_FIGURES: readonly ShowcaseDatasetFigure[] = [{ field: "balance", aggregation: "sum" }];

/** The key of the summed balance among the API's figures. */
const BALANCE_SUM = figureKey({ field: "balance", aggregation: "sum" });

/**
 * The members of `match` that `selection` ticks, as a match the API reads: the ticked ids, or every match but the
 * unticked ones. `null` when none is ticked.
 */
export function tickedMatch(match: GridMatch, selection: GridRowSelection): GridMatch | null {
  if (selection.kind === "explicit") {
    const ids = [...selection.ids];
    return ids.length === 0 ? null : matchWith(match, { kind: "condition", field: "id", operator: "in", values: ids });
  }
  const excluded = [...selection.excluded];
  return excluded.length === 0
    ? match
    : matchWith(match, { kind: "condition", field: "id", operator: "notIn", values: excluded });
}

/** The words of the footer: the matching members' total, and the ticked members' when some are ticked. */
export function balanceFooterText(
  total: ReadonlyMap<string, number>,
  ticked: ReadonlyMap<string, number> | null,
): { readonly total: string; readonly selected: string | null } {
  return {
    total: formatBalanceTotal([total.get(BALANCE_SUM) ?? 0]),
    selected: ticked === null ? null : formatBalanceTotal([ticked.get(BALANCE_SUM) ?? 0]),
  };
}

/** The footer's totals, summed by the API over every matching member and over the ticked ones. */
function BalanceFooter({
  match,
  selection,
}: {
  readonly match: GridMatch;
  readonly selection: GridRowSelection;
}): React.JSX.Element {
  const picked = tickedMatch(match, selection);
  const total = useShowcaseDatasetFigures(FREE_MEMBERS, BALANCE_FIGURES, match);
  // With none ticked, the ticked figures ask what the total does, so they cost no request.
  const ticked = useShowcaseDatasetFigures(FREE_MEMBERS, BALANCE_FIGURES, picked ?? match);
  const text = balanceFooterText(total, picked === null ? null : ticked);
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
}

/**
 * A footer line under the table with the total balance of every matching member, and of the ticked ones, worked out
 * by the API: the free example's `<tfoot>` total, as an app-side feature (FEATURE-REGISTRY.md, "Write your own
 * feature").
 */
function balanceTotal(): DataTableFeature {
  return {
    id: "balanceTotal",
    requires: [],
    tableFeatures: {},
    slots: {
      footer: (view) => (
        <BalanceFooter
          match={{ filter: view.runtime.query.filter, search: view.runtime.query.search }}
          selection={view.runtime.state.rowSelection}
        />
      ),
    },
  };
}

/** What a row action did to `member`, in words, for the status line. */
export function actionMessage(member: TeamMemberRow, actionId: string): string {
  switch (actionId) {
    case "remind":
      return `Reminder sent to ${member.name}.`;
    case "remove":
      return `${member.name} was removed from the directory.`;
    case "restore":
      return `${member.name} is back in the directory.`;
    default:
      return `Opened ${member.name}'s profile.`;
  }
}

/** A member removed from the directory, or put back by Undo. */
export interface MemberCommand extends GridCommandBase<"remove-member" | "restore-member"> {
  readonly rowId: string;
}

/** What the API is asked to do: remove the member, or restore the one removed. */
export function memberWrites(command: MemberCommand): readonly ShowcaseRowWrite[] {
  const { rowId } = command;
  return [
    command.type === "remove-member"
      ? { kind: "remove", datasetId: FREE_MEMBERS, rowId, version: null }
      : { kind: "restore", datasetId: FREE_MEMBERS, rowId },
  ];
}

/** Sends `type` for `member` through `port`, and says so once the API has applied it. */
export async function writeMember(
  port: GridCommandPort<MemberCommand>,
  type: MemberCommand["type"],
  member: TeamMemberRow,
  onDone: (message: string, removed: TeamMemberRow | null) => void,
): Promise<void> {
  const result = await port.execute({ type, commandId: crypto.randomUUID(), rowId: member.id }, {});
  if (result.kind !== "applied") return;
  if (type === "remove-member") onDone(actionMessage(member, "remove"), member);
  else onDone(actionMessage(member, "restore"), null);
}

/**
 * The menu's action `id` on a grid row's member: a profile or a reminder, said in the status line, or removing the
 * member on the API. A row that holds something else is left.
 */
export function actOnMember<TOriginal>(
  port: GridCommandPort<MemberCommand>,
  onDone: (message: string, removed: TeamMemberRow | null) => void,
  row: { readonly original: TOriginal },
  id: string,
): void {
  const member = recordOf(TeamMemberRowSchema, row);
  if (member === null) return;
  if (id === "remove") void writeMember(port, "remove-member", member, onDone);
  else onDone(actionMessage(member, id), null);
}

/** The rows' menu: a profile, a reminder, or removing the member on the API. */
export function memberActions(
  port: GridCommandPort<MemberCommand>,
  onDone: (message: string, removed: TeamMemberRow | null) => void,
): readonly RowAction[] {
  /** The action `id` on a row. */
  const act = <TOriginal,>(row: { readonly original: TOriginal }, id: string): void => actOnMember(port, onDone, row, id);
  return [
    { id: "view", label: "View profile", onSelect: (row): void => act(row, "view") },
    { id: "remind", label: "Send reminder", onSelect: (row): void => act(row, "remind") },
    { id: "remove", label: "Remove", destructive: true, onSelect: (row): void => act(row, "remove") },
  ];
}

/** The export's columns, by field. */
const EXPORT_HEADERS: ReadonlyMap<string, string> = new Map([
  ["name", "Member"],
  ["role", "Role"],
  ["status", "Status"],
  ["balance", "Balance"],
]);

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [memberColumn, roleColumn, statusColumn, balanceColumn];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
  // The tick column is pinned with the member, so the two stay together at the start.
  columnPinning: { start: [ROW_SELECTION_COLUMN_ID, "name"], end: [] },
};

/** What the last action said, and the member Undo puts back after a removal. */
interface LastAction {
  readonly message: string;
  readonly removed: TeamMemberRow | null;
}

/** The last action, Undo, and the features whose row actions go through the API. */
function useMemberActions(): {
  readonly last: LastAction;
  readonly undo: (member: TeamMemberRow) => void;
  readonly features: readonly DataTableFeature[];
} {
  const port = useShowcaseRowCommands(memberWrites);
  const serverExport = useShowcaseDatasetExport(FREE_MEMBERS, EXPORT_HEADERS);
  const [last, setLast] = React.useState<LastAction>({ message: "", removed: null });
  const onDone = React.useCallback((message: string, removed: TeamMemberRow | null): void => setLast({ message, removed }), []);
  const [features] = React.useState((): readonly DataTableFeature[] => [
    rowSelection({ rowLabel: (row): string => String(row.getValue("name")) }),
    sorting(),
    columnVisibility(),
    columnSizing(),
    columnPinning(),
    rowActions({ actions: memberActions(port, onDone), rowLabel: (row): string => String(row.getValue("name")) }),
    exporting({ title: "Member balances", formats: ["csv", "xlsx"], serverExport, serverFormats: ["csv", "xlsx"] }),
    balanceTotal(),
    pagination({ pageSizes: [5, 10, 25] }),
  ]);
  const undo = (member: TeamMemberRow): void => {
    void writeMember(port, "restore-member", member, onDone);
  };
  return { last, undo, features };
}

/**
 * Free example 24: member balances with a total under the table, summed by the API. Tick rows to see their total
 * beside everyone's; each row's menu sends a reminder or removes the member on the API, with Undo, and the total
 * follows. Columns can be hidden, resized and pinned from their header menus, and the Export menu writes the page, the
 * ticked rows or every matching member as CSV or Excel.
 */
export function DataTableFree24Example(): React.JSX.Element {
  const { last, undo, features } = useMemberActions();
  const source = useShowcaseDatasetSource(FREE_MEMBERS, TeamMemberRowSchema);
  const removed = last.removed;
  return (
    <Card className="w-full gap-0 py-0">
      <CardHeader className="border-b px-4 py-3">
        <CardTitle>Member balances</CardTitle>
        <CardDescription>The total covers every member; tick rows to total them too.</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <DataTable
          source={source}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Member balances"
          features={features}
          initialState={INITIAL_STATE}
        />
        <div className="flex min-h-9 items-center gap-2 px-4 py-2 text-sm text-muted-foreground">
          <p role="status">{last.message}</p>
          {removed === null ? null : (
            <Button variant="link" size="sm" onClick={(): void => undo(removed)}>
              Undo
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
