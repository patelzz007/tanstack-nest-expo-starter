// The row status feature (spec §5.8 "row status indicators"; Phase 4.4). The consumer says each row's status from its
// own data (a draft, being saved, saved, not saved, deleted); the grid shows it in a column of its own at the start,
// as an icon with its words, and marks the row with `data-status`, so styles and tests can find it. A deleted row is
// muted and struck through, and its status cell says "Deleted" to a screen reader.

import { DataTableRowStatus } from "@repo/ui/components/data-table/rows/row-status/data-table-row-status";
import type { Row, RowData } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDef, GridTableFeatures } from "../../grid-types";
import { DEFAULT_ROW_STATUS_LABELS, type GridRowStatus, type RowStatusLabels } from "./row-status-labels";

export type { GridRowStatus } from "./row-status-labels";

/** A row's status, for any row type; `null` when there is nothing to say. Read its values with `row.getValue`. */
export type GridRowStatusOf = <TData extends RowData>(row: Row<GridTableFeatures, TData>) => GridRowStatus | null;

/** How the row status feature behaves. */
export interface RowStatusOptions {
  /** Each row's status. */
  readonly statusOf: GridRowStatusOf;
  /** The copy; each status's words can be given on their own. */
  readonly labels?: { readonly column?: string; readonly status?: Partial<RowStatusLabels["status"]> };
}

/** The id of the status column. */
export const ROW_STATUS_COLUMN_ID = "rowStatus";

/** A status indicator at the start of each row, with `data-status` on the row and deleted rows muted. */
export function rowStatus(options: RowStatusOptions): GridFeature {
  return localisedGridFeature(
    (pack): RowStatusLabels => {
      const base = pack?.rowStatus ?? DEFAULT_ROW_STATUS_LABELS;
      return { ...base, ...options.labels, status: { ...base.status, ...options.labels?.status } };
    },
    (labels: RowStatusLabels): GridFeature => ({
      id: "rowStatus",
      requires: [],
      tableFeatures: {},
      slots: {
        leadingColumns: <TData extends RowData>(): readonly GridColumnDef<TData>[] => [
          {
            id: ROW_STATUS_COLUMN_ID,
            header: () => <span className="sr-only">{labels.column}</span>,
            meta: { label: labels.column },
            enableSorting: false,
            enableHiding: false,
            enableResizing: false,
            size: 40,
            cell: ({ row }) => {
              const status = options.statusOf(row);
              return status === null ? null : <DataTableRowStatus status={status} label={labels.status[status]} />;
            },
          },
        ],
        rowAttributes: (row) => {
          const status = options.statusOf(row);
          if (status === null) return {};
          return {
            data: { status },
            ...(status === "deleted" ? { className: "text-muted-foreground [&>td]:line-through" } : {}),
          };
        },
      },
    }),
  );
}
