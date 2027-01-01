import type { TeamMemberRow } from "@repo/contracts/showcase";
import { Button } from "@repo/ui/components/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  columnOrdering,
  columnPinning,
  columnSizing,
  columnVisibility,
  DataTable,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridQueryPort,
  type GridState,
} from "@repo/ui/components/data-table";
import { UserPlus } from "lucide-react";
import * as React from "react";

import { DIRECTORY_IDS_TO_ADD, DIRECTORY_MEMBERS } from "./data-table-free-22";
import {
  balanceColumn,
  countryColumn,
  FREE_MEMBER_COUNT,
  getMemberId,
  joinedColumn,
  memberColumn,
  roleColumn,
  statusColumn,
  useFreeMembers,
} from "./data-table-free-members";
import { withoutRows } from "./data-table-free-views";

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  memberColumn,
  roleColumn,
  countryColumn,
  statusColumn,
  joinedColumn,
  balanceColumn,
];
const FEATURES = [
  sorting(),
  columnVisibility(),
  columnOrdering(),
  columnSizing(),
  columnPinning(),
  pagination({ pageSizes: [5, 10, 25] }),
];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "joinedAt", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * Free example 19: the table in a card, with the title, a count and an "Add member" action in the card's header and
 * the column controls in the table's toolbar. The newest members come first. The API lists the directory's 70
 * members with the ones not added yet left out, so each press brings one more into the list.
 */
export function DataTableFree19Example(): React.JSX.Element {
  const directory = useFreeMembers(DIRECTORY_MEMBERS);
  const [added, setAdded] = React.useState(0);
  const members = React.useMemo(
    (): GridQueryPort<TeamMemberRow> => withoutRows(directory, new Set(DIRECTORY_IDS_TO_ADD.slice(added))),
    [directory, added],
  );
  const canAdd = added < DIRECTORY_IDS_TO_ADD.length;
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Members</CardTitle>
        <CardDescription>{`${String(FREE_MEMBER_COUNT + added)} people in the directory`}</CardDescription>
        <CardAction>
          <Button
            size="sm"
            disabled={!canAdd}
            onClick={(): void => {
              setAdded((count): number => count + 1);
            }}
          >
            <UserPlus aria-hidden="true" />
            Add member
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <DataTable
          source={members}
          columns={COLUMNS}
          getRowId={getMemberId}
          aria-label="Members"
          features={FEATURES}
          initialState={INITIAL_STATE}
        />
      </CardContent>
    </Card>
  );
}
