import type { TeamMemberRow } from "@repo/contracts/showcase";
import {
  analyticsCell,
  DataTable,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import { Mail, MapPin, UserRound, Wallet } from "lucide-react";
import type * as React from "react";

import { FREE_CURRENCY, getMemberId, useFreeMembers } from "./data-table-free-members";

/** A header's title after its icon. The icon is decoration: the title names the column. */
function IconHeader({ icon, title }: { readonly icon: React.ReactNode; readonly title: string }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="text-muted-foreground [&_svg]:size-3.5">
        {icon}
      </span>
      {title}
    </span>
  );
}

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  {
    accessorKey: "name",
    header: (): React.ReactNode => <IconHeader icon={<UserRound />} title="Name" />,
    meta: { label: "Name" },
    cell: analyticsCell(cellRenderer<TeamMemberRow, "avatar">("avatar", {})),
  },
  {
    accessorKey: "email",
    header: (): React.ReactNode => <IconHeader icon={<Mail />} title="E-mail" />,
    meta: { label: "E-mail" },
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<TeamMemberRow, "link">("link", { hrefFor: (member: TeamMemberRow): string => `mailto:${member.email}` }),
    ),
  },
  {
    accessorKey: "country",
    header: (): React.ReactNode => <IconHeader icon={<MapPin />} title="Country" />,
    meta: { label: "Country" },
  },
  {
    accessorKey: "balance",
    header: (): React.ReactNode => <IconHeader icon={<Wallet />} title="Balance" />,
    meta: { label: "Balance", align: "end" },
    cell: analyticsCell(cellRenderer<TeamMemberRow, "currency">("currency", { currency: FREE_CURRENCY })),
  },
];
const FEATURES = [sorting(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * Free example 10: headers with an icon before each title. Press a header to sort by it, and Shift with a press to add
 * it to the sort; the e-mail column does not sort, so its header is plain text.
 */
export function DataTableFree10Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Team members with header icons"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
