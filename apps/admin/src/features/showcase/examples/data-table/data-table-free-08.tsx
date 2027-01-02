import { type TeamMemberRow, TeamMemberRowSchema } from "@repo/contracts/showcase";
import {
  DataTable,
  detailPanel,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { countryColumn, emailColumn, getMemberId, nameColumn, statusColumn, useFreeMembers } from "./data-table-free-members";

/** The member a row holds, or `null`: the detail panel is handed the grid's row of any type, so it is read as a member. */
function memberOf<TRow>(original: TRow): TeamMemberRow | null {
  const member = TeamMemberRowSchema.safeParse(original);
  return member.success ? member.data : null;
}

/** A member's role, team and company, and their bio; nothing for a row that is not a member. */
export function MemberDetails<TRow>({ original }: { readonly original: TRow }): React.JSX.Element | null {
  const member = memberOf(original);
  if (member === null) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1 py-1 text-sm">
      <p className="font-medium text-foreground">{`${member.role} · ${member.team}, ${member.department}`}</p>
      <p className="text-muted-foreground">{member.bio}</p>
    </div>
  );
}

/** The name a row's toggle and panel are called by: its member's name, or the row's id when it is not a member. */
export function memberLabel<TRow>(row: { readonly id: string; readonly original: TRow }): string {
  return memberOf(row.original)?.name ?? row.id;
}

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, emailColumn, countryColumn, statusColumn];
const FEATURES = [
  detailPanel({
    render: (row): React.ReactNode => <MemberDetails original={row.original} />,
    rowLabel: (row): string => memberLabel(row),
  }),
  sorting(),
  pagination({ pageSizes: [5, 10, 25] }),
];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * Free example 8: expandable row details. The toggle at the start of a row opens a panel under it with the member's
 * role and bio; the panel moves focus in, and Escape or its close button brings it back.
 */
export function DataTableFree08Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members with details"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
