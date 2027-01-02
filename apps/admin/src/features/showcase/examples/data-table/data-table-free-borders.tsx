import type { TeamMemberRow } from "@repo/contracts/showcase";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  columnGroups,
  columnPinning,
  columnSizing,
  DataTable,
  pagination,
  ROW_SELECTION_COLUMN_ID,
  rowSelection,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { Field, FieldLabel } from "@repo/ui/components/field";
import { Switch } from "@repo/ui/components/switch";
import * as React from "react";

import {
  balanceColumn,
  companyColumn,
  getMemberId,
  joinedColumn,
  nameColumn,
  roleColumn,
  statusColumn,
  teamColumn,
  transactionsColumn,
  useFreeMembers,
} from "./data-table-free-members";

/** The member, their work and their account under two group headers, and the balance. */
const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  nameColumn,
  { id: "work", header: "Work", meta: { label: "Work" }, columns: [roleColumn, teamColumn, companyColumn] },
  { id: "account", header: "Account", meta: { label: "Account" }, columns: [statusColumn, transactionsColumn, joinedColumn] },
  balanceColumn,
];

/** Ticks, sorting, pinning, collapsible groups, resizable columns and pages, built once. */
const FEATURES: readonly DataTableFeature[] = [
  rowSelection({ rowLabel: (row): string => String(row.getValue("name")) }),
  sorting(),
  columnPinning(),
  columnGroups(),
  columnSizing(),
  pagination({ pageSizes: [5, 10, 25] }),
];

/** The tick and the name pinned to the start, the balance to the end, five members a page. */
const INITIAL_STATE: Partial<GridState> = {
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
  columnPinning: { start: [ROW_SELECTION_COLUMN_ID, "name"], end: ["balance"] },
};

/**
 * Free example "Bordered columns": `hasBorder` draws a line between every column, in the header and the body. The
 * pinned edges keep their shadow as their line, a group header's line spans its columns, and each resize handle lies
 * on its column's line. The switch turns the lines off and on, so the two looks can be compared on the same table.
 */
export function DataTableFreeBordersExample(): React.JSX.Element {
  const members = useFreeMembers();
  const [bordered, setBordered] = React.useState(true);
  const switchId = React.useId();
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Bordered columns</CardTitle>
        <CardDescription>A line between every column, for wide tables read across.</CardDescription>
        <CardAction>
          <Field orientation="horizontal">
            <Switch id={switchId} checked={bordered} onCheckedChange={setBordered} />
            <FieldLabel htmlFor={switchId}>Column borders</FieldLabel>
          </Field>
        </CardAction>
      </CardHeader>
      <CardContent>
        <DataTable
          source={members}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Members"
          features={FEATURES}
          initialState={INITIAL_STATE}
          hasBorder={bordered}
        />
      </CardContent>
    </Card>
  );
}
