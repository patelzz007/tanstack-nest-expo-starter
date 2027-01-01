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

import type { TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import { countryColumn, FREE_MEMBERS, getMemberId, joinedColumn, nameColumn, statusColumn } from "./data-table-free-members";

/** Each member's name by id, so a checkbox is named after its member rather than an id. */
const NAME_BY_ID: ReadonlyMap<string, string> = new Map(FREE_MEMBERS.map((member): [string, string] => [member.id, member.name]));

/** The name a member's checkbox is called by: the member's name, or the id of a row that is not a member. */
export function memberLabel(rowId: string): string {
  return NAME_BY_ID.get(rowId) ?? rowId;
}

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, countryColumn, statusColumn, joinedColumn];
const FEATURES = [
  rowSelection({ rowLabel: (row): string => memberLabel(row.id) }),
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
  return selection.kind === "explicit" ? selection.ids.size : (selection.total ?? FREE_MEMBERS.length) - selection.excluded.size;
}

/**
 * Free example 7: row selection. A checkbox on each row and one for the page in the header; Shift-click ticks a range,
 * and the ticks follow their members by id through a sort or a new page. The line underneath counts them.
 */
export function DataTableFree07Example(): React.JSX.Element {
  const [selection, setSelection] = React.useState<GridRowSelection | null>(null);
  const count = selectedCount(selection);
  return (
    <div className="flex flex-col gap-2">
      <DataTable
        data={FREE_MEMBERS}
        columns={COLUMNS}
        getRowId={getMemberId}
        aria-label="Team members to select"
        features={FEATURES}
        initialState={INITIAL_STATE}
        onRowSelectionChange={setSelection}
      />
      <p className="text-sm text-muted-foreground">
        {count === 0 ? "No members selected" : `${String(count)} of ${String(FREE_MEMBERS.length)} members selected`}
      </p>
    </div>
  );
}
