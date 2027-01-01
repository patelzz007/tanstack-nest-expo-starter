import { Button } from "@repo/ui/components/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  columnOrdering,
  columnPinning,
  columnSizing,
  columnVisibility,
  DataTable,
  filtering,
  globalSearch,
  pagination,
  rowActions,
  rowSelection,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridFilterOption,
  type GridState,
} from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { Copy, Trash2, UserPlus } from "lucide-react";
import * as React from "react";

import { SAMPLE_AS_OF_MS, teamMembersDataset, type TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import {
  countryColumn,
  emailColumn,
  FREE_MEMBERS,
  getMemberId,
  joinedColumn,
  MEMBER_STATUS_OPTIONS,
  memberColumn,
  roleColumn,
  statusColumn,
} from "./data-table-free-members";

/** The made-up members "Add member" brings in, one a press: the directory's next ten, joining today. */
export const DIRECTORY_MEMBERS_TO_ADD: readonly TeamMemberRow[] = teamMembersDataset
  .rows({ size: FREE_MEMBERS.length + 10 })
  .slice(FREE_MEMBERS.length)
  .map((member): TeamMemberRow => ({ ...member, status: "pending", joinedAt: SAMPLE_AS_OF_MS, lastActiveAt: SAMPLE_AS_OF_MS }));

/**
 * The status filter's choices, each with how many members of the whole directory have it.
 * TODO(#51 wiring): faceting() — live counts of the rows the search and the other filters leave.
 */
export const STATUS_FILTER_OPTIONS: readonly GridFilterOption[] = MEMBER_STATUS_OPTIONS.map((option): GridFilterOption => ({
  value: option.value,
  label: `${option.label} (${String(FREE_MEMBERS.filter((member): boolean => member.status === option.value).length)})`,
}));

/**
 * The directory's columns: the member, where they are, what they do, when they joined and their status. The E-mail
 * column starts hidden (the member cell already shows the address) but is there so the search finds a member by e-mail.
 */
export const DIRECTORY_COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  memberColumn,
  emailColumn,
  countryColumn,
  roleColumn,
  joinedColumn,
  statusColumn,
];

/** The directory opens sorted by name from Z to A, five a page, with the E-mail column hidden. */
export const DIRECTORY_INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  columnVisibility: { email: false },
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/** What the directory does to its rows: remove a member by id. */
export interface DirectoryCommands {
  readonly remove: (memberId: string) => void;
}

/** Copies a member's id to the clipboard, and says in a toast whether it worked. */
export async function copyMemberId(memberId: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(memberId);
    toastMessage.success({ title: "ID copied", description: memberId });
  } catch {
    toastMessage.error({ title: "The ID could not be copied", description: memberId });
  }
}

/**
 * The directory's features, in toolbar order: search, the status filter, the column controls (resizing only when
 * `resizable`), row ticks, a row menu (copy a member's id, remove them) and the pager.
 */
export function directoryFeatures(commands: DirectoryCommands, resizable: boolean): readonly DataTableFeature[] {
  return [
    globalSearch(),
    filtering({ columns: { status: { kind: "multi-select", label: "Status", options: STATUS_FILTER_OPTIONS } } }),
    sorting(),
    columnVisibility(),
    columnOrdering(),
    ...(resizable ? [columnSizing()] : []),
    columnPinning(),
    rowSelection({ rowLabel: (row): string => String(row.getValue("name")) }),
    rowActions({
      rowLabel: (row): string => String(row.getValue("name")),
      actions: [
        {
          id: "copy-id",
          label: "Copy ID",
          icon: <Copy aria-hidden="true" />,
          onSelect: (row): void => {
            void copyMemberId(row.id);
          },
        },
        {
          id: "remove",
          label: "Remove member",
          icon: <Trash2 aria-hidden="true" />,
          destructive: true,
          onSelect: (row): void => {
            commands.remove(row.id);
          },
        },
      ],
    }),
    pagination({ pageSizes: [5, 10, 25] }),
  ];
}

/** The directory's rows and what changes them: members added from the ten to add, and members removed. */
export interface MemberDirectory {
  readonly members: readonly TeamMemberRow[];
  readonly canAdd: boolean;
  readonly add: () => void;
  readonly features: readonly DataTableFeature[];
}

/** The directory's state: the members added and removed, and its features, built once with the remove command. */
export function useMemberDirectory(resizable: boolean): MemberDirectory {
  const [added, setAdded] = React.useState(0);
  const [removed, setRemoved] = React.useState<ReadonlySet<string>>(new Set());
  // Built once: a table reads its feature list on its first render. The remove command only calls a state setter.
  const [features] = React.useState((): readonly DataTableFeature[] =>
    directoryFeatures(
      {
        remove: (memberId: string): void => {
          setRemoved((current): ReadonlySet<string> => new Set([...current, memberId]));
        },
      },
      resizable,
    ),
  );
  const members = React.useMemo(
    (): readonly TeamMemberRow[] =>
      [...DIRECTORY_MEMBERS_TO_ADD.slice(0, added), ...FREE_MEMBERS].filter((member): boolean => !removed.has(member.id)),
    [added, removed],
  );
  return {
    members,
    canAdd: added < DIRECTORY_MEMBERS_TO_ADD.length,
    add: (): void => {
      setAdded((count): number => count + 1);
    },
    features,
  };
}

/** The "Add member" button of the directory's header; off once the ten to add are in. */
export function AddMemberButton({ directory }: { readonly directory: MemberDirectory }): React.JSX.Element {
  return (
    <Button size="sm" disabled={!directory.canAdd} onClick={directory.add}>
      <UserPlus aria-hidden="true" />
      Add member
    </Button>
  );
}

/**
 * Free example 22: a directory to work through. The toolbar searches every column and filters by status, with a count
 * per status; rows can be ticked one by one, by page or every match; each row has a menu to copy its id or remove
 * the member; the header adds a member; and every column can be hidden, moved, pinned and resized.
 */
export function DataTableFree22Example(): React.JSX.Element {
  const directory = useMemberDirectory(true);
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Team members</CardTitle>
        <CardDescription>{`${String(directory.members.length)} members`}</CardDescription>
        <CardAction>
          <AddMemberButton directory={directory} />
        </CardAction>
      </CardHeader>
      <CardContent>
        <DataTable
          data={directory.members}
          columns={DIRECTORY_COLUMNS}
          getRowId={getMemberId}
          aria-label="Team members"
          features={directory.features}
          initialState={DIRECTORY_INITIAL_STATE}
        />
      </CardContent>
    </Card>
  );
}
