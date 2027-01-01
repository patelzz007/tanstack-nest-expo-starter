import {
  DataTable,
  detailPanel,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import type { TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import { countryColumn, emailColumn, FREE_MEMBERS, getMemberId, nameColumn, statusColumn } from "./data-table-free-members";

/** Each member by id: the detail panel is handed TanStack's row for any row type, so it finds its member by the id. */
const MEMBER_BY_ID: ReadonlyMap<string, TeamMemberRow> = new Map(
  FREE_MEMBERS.map((member): [string, TeamMemberRow] => [member.id, member]),
);

/** A member's role, team and company, and their bio. */
export function MemberDetails({ memberId }: { readonly memberId: string }): React.JSX.Element | null {
  const member = MEMBER_BY_ID.get(memberId);
  if (member === undefined) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1 py-1 text-sm">
      <p className="font-medium text-foreground">{`${member.role} · ${member.team}, ${member.department}`}</p>
      <p className="text-muted-foreground">{member.bio}</p>
    </div>
  );
}

/** The name a member's toggle and panel are called by: the member's name, or the id of a row that is not a member. */
export function memberLabel(rowId: string): string {
  return MEMBER_BY_ID.get(rowId)?.name ?? rowId;
}

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, emailColumn, countryColumn, statusColumn];
const FEATURES = [
  detailPanel({
    render: (row): React.ReactNode => <MemberDetails memberId={row.id} />,
    rowLabel: (row): string => memberLabel(row.id),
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
  return (
    <DataTable
      data={FREE_MEMBERS}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members with details"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
