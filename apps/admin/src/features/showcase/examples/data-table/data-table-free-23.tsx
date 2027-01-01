import { DataTable, type GridState } from "@repo/ui/components/data-table";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@repo/ui/components/frame";
import type * as React from "react";

import { AddMemberButton, DIRECTORY_COLUMNS, DIRECTORY_INITIAL_STATE, useMemberDirectory } from "./data-table-free-22";
import { getMemberId } from "./data-table-free-members";

/** Example 22's start, in compact rows. */
const INITIAL_STATE: Partial<GridState> = { ...DIRECTORY_INITIAL_STATE, density: "compact" };

/**
 * Free example 23: example 22's directory made dense for a busy screen, in a frame. Rows are compact and columns keep
 * their widths (no resize handles); search, the status filter, ticks, the row menu and the other column controls
 * work as before.
 */
export function DataTableFree23Example(): React.JSX.Element {
  const directory = useMemberDirectory(false);
  return (
    <Frame className="w-full" stacked dense>
      <FrameHeader className="flex w-full flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <FrameTitle>Team members</FrameTitle>
          <FrameDescription>{`${String(directory.members.length)} members, compact rows`}</FrameDescription>
        </div>
        <AddMemberButton directory={directory} />
      </FrameHeader>
      <FramePanel>
        <DataTable
          data={directory.members}
          columns={DIRECTORY_COLUMNS}
          getRowId={getMemberId}
          aria-label="Team members"
          features={directory.features}
          initialState={INITIAL_STATE}
        />
      </FramePanel>
    </Frame>
  );
}
