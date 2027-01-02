import { type TeamMemberRow, TeamMemberRowSchema } from "@repo/contracts/showcase";
import {
  DataTable,
  pagination,
  rowSelection,
  sorting,
  type DataTableColumnDef,
  type GridRowSelection,
  type GridState,
} from "@repo/ui/components/data-table";
import * as React from "react";

import {
  countryColumn,
  FREE_MEMBER_COUNT,
  getMemberId,
  joinedColumn,
  nameColumn,
  statusColumn,
  useFreeMembers,
} from "./data-table-free-members";

/**
 * The name a row's checkbox is called by: its member's name, or the row's id when it is not a member. The grid hands
 * the label its own row, of any type, so the row is read as a member.
 */
export function memberLabel<TRow>(row: { readonly id: string; readonly original: TRow }): string {
  const member = TeamMemberRowSchema.safeParse(row.original);
  return member.success ? member.data.name : row.id;
}

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, countryColumn, statusColumn, joinedColumn];
const FEATURES = [
  rowSelection({ rowLabel: (row): string => memberLabel(row) }),
  sorting(),
  pagination({ pageSizes: [5, 10, 25] }),
];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/** How many members a selection holds: the ticked ones, or every member but the unticked ones. */
export function selectedCount(selection: GridRowSelection | null): number {
  if (selection === null) {
    return 0;
  }
  return selection.kind === "explicit" ? selection.ids.size : (selection.total ?? FREE_MEMBER_COUNT) - selection.excluded.size;
}

/**
 * Free example 7: row selection. A checkbox on each row and one for the page in the header; Shift-click ticks a range,
 * and the ticks follow their members by id through a sort or a new page, which the API reads. The line underneath counts them.
 */
export function DataTableFree07Example(): React.JSX.Element {
  const members = useFreeMembers();
  const [selection, setSelection] = React.useState<GridRowSelection | null>(null);
  const count = selectedCount(selection);
  return (
    <div className="flex flex-col gap-2">
      <DataTable
        source={members}
        columns={COLUMNS}
        getRowId={getMemberId}
        aria-label="Team members to select"
        features={FEATURES}
        initialState={INITIAL_STATE}
        onRowSelectionChange={setSelection}
      />
      <p className="text-sm text-muted-foreground">
        {count === 0 ? "No members selected" : `${String(count)} of ${String(FREE_MEMBER_COUNT)} members selected`}
      </p>
    </div>
  );
}
