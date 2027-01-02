import type { TeamMemberRow } from "@repo/contracts/showcase";
import { Avatar, AvatarBadge, AvatarFallback } from "@repo/ui/components/avatar";
import { DataTable, pagination, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import { cn } from "@repo/ui/lib/utils";
import type * as React from "react";

import { countryColumn, useFreeMembers, getMemberId, statusColumn } from "./data-table-free-members";

/** How a presence is drawn and named: the dot's tone, and the word a screen reader hears instead of the colour. */
export function presenceOf(presence: TeamMemberRow["presence"]): { readonly label: string; readonly className: string } {
  switch (presence) {
    case "online":
      return { label: "Online", className: "bg-success" };
    case "away":
      return { label: "Away", className: "bg-warning" };
    case "offline":
      return { label: "Offline", className: "bg-muted-foreground" };
  }
}

/** The member's initials with a presence dot, their name, and the presence in words for a screen reader. */
function PresenceNameCell({ row }: { readonly row: { readonly original: TeamMemberRow } }): React.JSX.Element {
  const member = row.original;
  const presence = presenceOf(member.presence);
  return (
    <span className="inline-flex items-center gap-2">
      <Avatar size="sm">
        <AvatarFallback>{member.initials}</AvatarFallback>
        <AvatarBadge className={cn("p-0", presence.className)} />
      </Avatar>
      <span className="font-medium text-foreground">{member.name}</span>
      <span className="sr-only">{`, ${presence.label}`}</span>
    </span>
  );
}

const PRESENCE_NAME_COLUMN: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "name",
  header: "Name",
  meta: { label: "Name" },
  cell: PresenceNameCell,
};

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [PRESENCE_NAME_COLUMN, countryColumn, statusColumn];
const FEATURES = [sorting(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * No divider lines between rows, a gap instead, and rounded ends on each row's hover: the table's `className`. The
 * wrapper only takes the outer frame away.
 */
export const BORDERLESS_CLASS =
  "border-separate border-spacing-y-1 [&_tr]:border-0 [&_tbody_tr:hover]:bg-transparent [&_tbody_tr:hover>td]:bg-muted/50 [&_tbody_td:first-child]:rounded-s-lg [&_tbody_td:last-child]:rounded-e-lg";

/** Free example 4: borderless rows with rounded ends, and a presence dot on each member's avatar. */
export function DataTableFree04Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <div className="[&_[data-slot=data-table-viewport]]:border-0">
      <DataTable
        source={members}
        columns={COLUMNS}
        getRowId={getMemberId}
        aria-label="Team members without borders"
        features={FEATURES}
        initialState={INITIAL_STATE}
        className={BORDERLESS_CLASS}
      />
    </div>
  );
}
