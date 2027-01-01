// The parts the free examples share (owner answer 4): the seeded team members (sample data F1) and their columns, each
// drawn by a renderer of the cell registry. An example picks the columns it shows and the features it turns on; the
// columns never change, so every example reads the same directory the same way.

import { analyticsCell, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { cellRenderer, type StatusCellOption } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { SAMPLE_CURRENCY, teamMembersDataset, type TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

/** The 60 members of the directory, the same on every render and every machine. */
export const FREE_MEMBERS: readonly TeamMemberRow[] = teamMembersDataset.rows().toArray();

/** A member's id, which the table addresses the row by. */
export function getMemberId(member: TeamMemberRow): string {
  return member.id;
}

/** The statuses and the tone each is shown in. */
export const MEMBER_STATUS_OPTIONS: readonly StatusCellOption[] = [
  { value: "active", label: "Active", tone: "success" },
  { value: "pending", label: "Pending", tone: "warning" },
  { value: "inactive", label: "Inactive", tone: "muted" },
  { value: "blocked", label: "Blocked", tone: "danger" },
];

/** The member's initials and name, with their e-mail address underneath. */
export const memberColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "name",
  header: "Member",
  meta: { label: "Member" },
  size: 240,
  cell: analyticsCell(
    cellRenderer<TeamMemberRow, "avatar">("avatar", { descriptionFor: (member: TeamMemberRow): string => member.email }),
  ),
};

/** The member's initials and name alone. */
export const nameColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "name",
  header: "Name",
  meta: { label: "Name" },
  size: 200,
  cell: analyticsCell(cellRenderer<TeamMemberRow, "avatar">("avatar", {})),
};

/** The e-mail address as a mailto link. */
export const emailColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "email",
  header: "E-mail",
  meta: { label: "E-mail" },
  size: 250,
  cell: analyticsCell(
    cellRenderer<TeamMemberRow, "link">("link", { hrefFor: (member: TeamMemberRow): string => `mailto:${member.email}` }),
  ),
};

/** The member's role. */
export const roleColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "role",
  header: "Role",
  meta: { label: "Role" },
  size: 170,
};

/** The member's team. */
export const teamColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "team",
  header: "Team",
  meta: { label: "Team" },
  size: 150,
};

/** The member's company. */
export const companyColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "company",
  header: "Company",
  meta: { label: "Company" },
  size: 240,
};

/** A flag and the market's name. The flag is decoration: the name says the same. */
function CountryCell({ row }: { readonly row: { readonly original: TeamMemberRow } }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true">{row.original.flag}</span>
      <span>{row.original.country}</span>
    </span>
  );
}

/** The member's market, with its flag. */
export const countryColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "country",
  header: "Country",
  meta: { label: "Country" },
  size: 160,
  cell: CountryCell,
};

/** The member's status as a toned pill. */
export const statusColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "status",
  header: "Status",
  meta: { label: "Status" },
  size: 120,
  cell: analyticsCell(cellRenderer<TeamMemberRow, "status">("status", { options: MEMBER_STATUS_OPTIONS })),
};

/** The balance in ringgit (the row holds sen), right-aligned. */
export const balanceColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "balance",
  header: "Balance",
  meta: { label: "Balance", align: "end" },
  size: 140,
  cell: analyticsCell(cellRenderer<TeamMemberRow, "currency">("currency", { currency: SAMPLE_CURRENCY })),
};

/** The number of transactions, right-aligned. */
export const transactionsColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "transactions",
  header: "Transactions",
  meta: { label: "Transactions", align: "end" },
  size: 130,
  cell: analyticsCell(cellRenderer<TeamMemberRow, "number">("number", {})),
};

/** The day the member joined, in the viewer's time zone. */
export const joinedColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "joinedAt",
  header: "Joined",
  meta: { label: "Joined" },
  size: 140,
  cell: analyticsCell(cellRenderer<TeamMemberRow, "date">("date", {})),
};

/** How long ago the member was last active. */
export const lastActiveColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "lastActiveAt",
  header: "Last active",
  meta: { label: "Last active" },
  size: 140,
  cell: analyticsCell(cellRenderer<TeamMemberRow, "date">("date", { mode: "relative" })),
};
