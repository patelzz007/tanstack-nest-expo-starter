import type { TeamMemberRow } from "@repo/contracts/showcase";
import type { GridFacetPort } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  columnOrdering,
  columnPinning,
  columnSizing,
  columnVisibility,
  DataTable,
  faceting,
  filtering,
  globalSearch,
  pagination,
  rowActions,
  rowSelection,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridFilterOption,
  type GridQueryPort,
  type GridState,
} from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { Copy, Trash2, UserPlus } from "lucide-react";
import * as React from "react";

import { useShowcaseDatasetFacets } from "@/features/showcase/application/showcase-dataset-source";

import {
  countryColumn,
  emailColumn,
  FREE_MEMBER_COUNT,
  getMemberId,
  joinedColumn,
  MEMBER_STATUS_OPTIONS,
  memberColumn,
  roleColumn,
  statusColumn,
  useFreeMembers,
} from "./data-table-free-members";
import { rowsLeftOut, type RowsLeftOut, withoutFacetRows, withoutRows } from "./data-table-free-views";

/** The directory's dataset: its 60 members and the ten more "Add member" brings in. */
export const DIRECTORY_MEMBERS = "team-members-70";

/** The ids of the ten members "Add member" brings in, one a press: the directory's next ten, 61 to 70. */
export const DIRECTORY_IDS_TO_ADD: readonly string[] = Array.from(
  { length: 10 },
  (_, index): string => `MEM-${String(FREE_MEMBER_COUNT + index + 1).padStart(4, "0")}`,
);

/** The status filter's choices. `faceting()` writes beside each how many of the rows the search leaves have it. */
export const STATUS_FILTER_OPTIONS: readonly GridFilterOption[] = MEMBER_STATUS_OPTIONS.map((option): GridFilterOption => ({
  value: option.value,
  label: option.label,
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
 * The directory's features, in toolbar order: search, the status filter, a live count per status, the column controls (resizing only when
 * `resizable`), row ticks, a row menu (copy a member's id, remove them) and the pager.
 */
export function directoryFeatures(
  commands: DirectoryCommands,
  resizable: boolean,
  facets: GridFacetPort,
): readonly DataTableFeature[] {
  return [
    globalSearch(),
    filtering({ columns: { status: { kind: "multi-select", label: "Status", options: STATUS_FILTER_OPTIONS } } }),
    faceting({ port: facets }),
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
  /** The members listed, read from the API with the ones not added yet and the removed ones left out. */
  readonly source: GridQueryPort<TeamMemberRow>;
  /** How many members the directory lists. */
  readonly count: number;
  readonly canAdd: boolean;
  readonly add: () => void;
  readonly features: readonly DataTableFeature[];
}

/** The directory's state: the members added and removed, and its features, built once with the remove command. */
export function useMemberDirectory(resizable: boolean): MemberDirectory {
  const members = useFreeMembers(DIRECTORY_MEMBERS);
  const counts = useShowcaseDatasetFacets(DIRECTORY_MEMBERS);
  const [added, setAdded] = React.useState(0);
  const [removed, setRemoved] = React.useState<ReadonlySet<string>>(new Set());
  const hidden = React.useMemo(
    (): ReadonlySet<string> => new Set([...DIRECTORY_IDS_TO_ADD.slice(added), ...removed]),
    [added, removed],
  );
  // The counts' port is built once with the features, so it reads the rows left out as they are when it asks.
  const [leftOut] = React.useState((): RowsLeftOut => rowsLeftOut(hidden));
  React.useEffect((): void => {
    leftOut.write(hidden);
  }, [leftOut, hidden]);
  // Built once: a table reads its feature list on its first render. The remove command only calls a state setter.
  const [features] = React.useState((): readonly DataTableFeature[] =>
    directoryFeatures(
      {
        remove: (memberId: string): void => {
          setRemoved((current): ReadonlySet<string> => new Set([...current, memberId]));
        },
      },
      resizable,
      withoutFacetRows(counts, leftOut.read),
    ),
  );
  const source = React.useMemo((): GridQueryPort<TeamMemberRow> => withoutRows(members, hidden), [members, hidden]);
  return {
    source,
    count: FREE_MEMBER_COUNT + added - removed.size,
    canAdd: added < DIRECTORY_IDS_TO_ADD.length,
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
        <CardDescription>{`${String(directory.count)} members`}</CardDescription>
        <CardAction>
          <AddMemberButton directory={directory} />
        </CardAction>
      </CardHeader>
      <CardContent>
        <DataTable
          source={directory.source}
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
