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
  type GridState,
} from "@repo/ui/components/data-table";
import { UserPlus } from "lucide-react";
import * as React from "react";

import type { TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import { DIRECTORY_MEMBERS_TO_ADD } from "./data-table-free-22";
import {
  balanceColumn,
  countryColumn,
  FREE_MEMBERS,
  getMemberId,
  joinedColumn,
  memberColumn,
  roleColumn,
  statusColumn,
} from "./data-table-free-members";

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
 * the column controls in the table's toolbar. The newest members come first, so a member just added is in view.
 */
export function DataTableFree19Example(): React.JSX.Element {
  const [added, setAdded] = React.useState(0);
  const members = React.useMemo(
    (): readonly TeamMemberRow[] => [...DIRECTORY_MEMBERS_TO_ADD.slice(0, added), ...FREE_MEMBERS],
    [added],
  );
  const canAdd = added < DIRECTORY_MEMBERS_TO_ADD.length;
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Members</CardTitle>
        <CardDescription>{`${String(members.length)} people in the directory`}</CardDescription>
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
          data={members}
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
