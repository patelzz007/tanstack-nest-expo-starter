import { type TeamMemberRow, TeamMemberRowSchema } from "@repo/contracts/showcase";
import {
  DataTable,
  grouping,
  pagination,
  sorting,
  type DataTableAnalyticsState,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { useShowcaseDatasetAnalytics } from "@/features/showcase/application/showcase-dataset-source";

import {
  countryColumn,
  FREE_MEMBERS,
  getMemberId,
  nameColumn,
  roleColumn,
  statusColumn,
  teamColumn,
} from "./data-table-free-members";

/** The member's department, the tree's top level. */
const departmentColumn: DataTableColumnDef<TeamMemberRow> = {
  accessorKey: "department",
  header: "Department",
  meta: { label: "Department" },
};

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  nameColumn,
  departmentColumn,
  teamColumn,
  roleColumn,
  countryColumn,
  statusColumn,
];
const FEATURES = [sorting(), grouping({ columns: ["department", "team"] }), pagination({ pageSizes: [3, 5] })];

/** Inside a team, its members by name; three departments a page. */
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: false }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 3 },
};

/** The id the grouping gives a group: the JSON list of its keys, each written `v` and the value. */
export function groupIdOf(keys: readonly string[]): string {
  return JSON.stringify(keys.map((key: string): string => `v${key}`));
}

/** Departments, then their teams; Engineering and its Platform team start open, every other group closed. */
const INITIAL_ANALYTICS: Partial<DataTableAnalyticsState> = {
  grouping: [{ column: "department" }, { column: "team" }],
  groupExpansion: { default: "collapsed", except: [groupIdOf(["Engineering"]), groupIdOf(["Engineering", "Platform"])] },
};

/**
 * Free example 30: the directory as a tree of departments, their teams and their members, grouped and counted by the
 * API (`QUERY /showcase-datasets/:id/analytics`). Open a department or a team with its toggle (or the arrow keys), or
 * everything at once from the toolbar. The pager turns pages of three departments, which the API cuts and counts.
 */
export function DataTableFree30Example(): React.JSX.Element {
  const members = useShowcaseDatasetAnalytics(FREE_MEMBERS, TeamMemberRowSchema);
  return (
    <DataTable
      analyticsSource={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Organisation"
      features={FEATURES}
      initialState={INITIAL_STATE}
      initialAnalyticsState={INITIAL_ANALYTICS}
    />
  );
}
