import type { TeamMemberRow } from "@repo/contracts/showcase";
import {
  DataTable,
  pagination,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { DropdownMenuItem } from "@repo/ui/components/dropdown-menu";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, X } from "lucide-react";
import type * as React from "react";

import { balanceColumn, companyColumn, useFreeMembers, getMemberId, nameColumn, roleColumn } from "./data-table-free-members";

/** The copy of the header sort menu. */
export interface SortMenuLabels {
  readonly ascending: string;
  readonly descending: string;
  readonly clear: string;
}

const SORT_MENU_LABELS: SortMenuLabels = { ascending: "Sort ascending", descending: "Sort descending", clear: "Clear sort" };

/**
 * An app-level feature: "Sort ascending", "Sort descending" and "Clear sort" in each sortable column's header menu, beside
 * the sort button `sorting()` puts on the header itself. It needs `sorting()`, so without it the table warns and leaves
 * it off.
 */
export function sortMenu(labels: SortMenuLabels = SORT_MENU_LABELS): DataTableFeature {
  return {
    id: "sortMenu",
    requires: ["sorting"],
    tableFeatures: {},
    slots: {
      headerMenuItems: (header) => {
        const { column } = header;
        if (!column.getCanSort()) {
          return null;
        }
        const sorted = column.getIsSorted();
        return (
          <>
            <DropdownMenuItem onClick={(): void => column.toggleSorting(false, false)} disabled={sorted === "asc"}>
              <ArrowUpNarrowWide aria-hidden="true" />
              {labels.ascending}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={(): void => column.toggleSorting(true, false)} disabled={sorted === "desc"}>
              <ArrowDownWideNarrow aria-hidden="true" />
              {labels.descending}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={(): void => column.clearSorting()} disabled={sorted === false}>
              <X aria-hidden="true" />
              {labels.clear}
            </DropdownMenuItem>
          </>
        );
      },
    },
  };
}

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [
  { ...nameColumn, header: "Staff", meta: { label: "Staff" } },
  companyColumn,
  { ...roleColumn, header: "Occupation", meta: { label: "Occupation" } },
  balanceColumn,
];
const FEATURES = [sorting({ multi: false }), sortMenu(), pagination({ pageSizes: [5, 10, 25] })];
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "name", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
};

/**
 * Free example 11: a menu on every header that sorts its column either way or clears the sort. The menu comes from a
 * small feature written in the app, `sortMenu()`, which shows how a table grows a header control without a new prop.
 */
export function DataTableFree11Example(): React.JSX.Element {
  const members = useFreeMembers();
  return (
    <DataTable
      source={members}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Staff"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
