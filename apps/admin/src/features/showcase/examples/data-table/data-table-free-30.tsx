import {
  TEAM_MEMBER_DEPARTMENTS,
  type TeamMemberRow,
  TeamMemberRowSchema,
  type TeamMemberStatus,
} from "@repo/contracts/showcase";
import {
  DataTable,
  expanding,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import { AvatarCell, StatusCell } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import { useShowcaseDatasetRowsForAnalytics } from "@/features/showcase/application/showcase-dataset-source";

import { FREE_MEMBERS, MEMBER_STATUS_OPTIONS } from "./data-table-free-members";

/** One line of the organisation: a department, a team in it, or a member of a team. */
export interface OrgNode {
  readonly id: string;
  readonly kind: "department" | "team" | "member";
  readonly name: string;
  /** A member's role, or how many members a department or team has. */
  readonly detail: string;
  /** A member's market with its flag; empty for a department or a team. */
  readonly country: string;
  /** A member's status; `null` for a department or a team. */
  readonly status: TeamMemberStatus | null;
  readonly children: readonly OrgNode[];
}

/** "1 member", "12 members". */
function memberCount(count: number): string {
  return count === 1 ? "1 member" : `${String(count)} members`;
}

/** A member as a leaf of the tree. */
function memberNode(member: TeamMemberRow): OrgNode {
  return {
    id: member.id,
    kind: "member",
    name: member.name,
    detail: member.role,
    country: `${member.flag} ${member.country}`,
    status: member.status,
    children: [],
  };
}

/**
 * The organisation as a tree: each department, in the directory's order, holds its teams, and each team its members
 * by name. A department or team with nobody in it is left out.
 */
export function organisationTree(members: readonly TeamMemberRow[]): OrgNode[] {
  return TEAM_MEMBER_DEPARTMENTS.flatMap((department): OrgNode[] => {
    const teams = department.teams.flatMap((team): OrgNode[] => {
      const inTeam = members
        .filter((member): boolean => member.department === department.name && member.team === team)
        .toSorted((left, right): number => left.name.localeCompare(right.name, "en"));
      return inTeam.length === 0
        ? []
        : [
            {
              id: `team-${department.name}-${team}`,
              kind: "team",
              name: team,
              detail: memberCount(inTeam.length),
              country: "",
              status: null,
              children: inTeam.map(memberNode),
            },
          ];
    });
    const count = teams.reduce((sum, team): number => sum + team.children.length, 0);
    return teams.length === 0
      ? []
      : [
          {
            id: `department-${department.name}`,
            kind: "department",
            name: department.name,
            detail: memberCount(count),
            country: "",
            status: null,
            children: teams,
          },
        ];
  });
}

/** A member's initials and name; a department's or a team's name in bold. */
function OrgNameCell({ row }: { readonly row: { readonly original: OrgNode } }): React.JSX.Element {
  const node = row.original;
  return node.kind === "member" ? (
    <AvatarCell row={node} value={node.name} config={{}} />
  ) : (
    <span className={node.kind === "department" ? "font-semibold" : "font-medium"}>{node.name}</span>
  );
}

/** A member's status pill; nothing for a department or a team. */
function OrgStatusCell({ row }: { readonly row: { readonly original: OrgNode } }): React.JSX.Element | null {
  const node = row.original;
  return node.status === null ? null : <StatusCell row={node} value={node.status} config={{ options: MEMBER_STATUS_OPTIONS }} />;
}

const COLUMNS: readonly DataTableColumnDef<OrgNode>[] = [
  { accessorKey: "name", header: "Name", meta: { label: "Name" }, cell: OrgNameCell },
  { accessorKey: "detail", header: "Role", meta: { label: "Role" } },
  { accessorKey: "country", header: "Country", meta: { label: "Country" } },
  { accessorKey: "status", header: "Status", meta: { label: "Status" }, cell: OrgStatusCell, enableSorting: false },
];
const FEATURES = [
  expanding({ paginateExpandedRows: false, rowLabel: (row): string => String(row.getValue("name")) }),
  sorting(),
  pagination({ pageSizes: [3, 5] }),
];
const INITIAL_STATE: Partial<GridState> = {
  expanded: { "department-Engineering": true, "team-Engineering-Platform": true },
  pagination: { kind: "offset", pageIndex: 0, pageSize: 3 },
};

/** A node's id. */
function getNodeId(node: OrgNode): string {
  return node.id;
}

/** A node's children. */
function getChildren(node: OrgNode): readonly OrgNode[] {
  return node.children;
}

/**
 * Free example 30: a tree of departments, their teams and their members. Open a department or a team with its toggle
 * (or the arrow keys), or everything at once from the toolbar; a page holds three departments, children included.
 */
export function DataTableFree30Example(): React.JSX.Element {
  // analytics: wired by the analytics track. The tree is built from every member, so the rows come whole until the
  // grid reads the grouped rows from the API (QUERY /showcase-datasets/:id/analytics).
  const members = useShowcaseDatasetRowsForAnalytics(FREE_MEMBERS, TeamMemberRowSchema);
  const organisation = React.useMemo((): readonly OrgNode[] => organisationTree(members), [members]);
  return (
    <DataTable
      data={organisation}
      columns={COLUMNS}
      getRowId={getNodeId}
      getSubRows={getChildren}
      aria-label="Organisation"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
