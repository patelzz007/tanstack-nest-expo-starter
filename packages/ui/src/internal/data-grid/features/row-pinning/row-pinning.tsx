// The row pinning feature (spec §5.8 "row pinning"; Phase 4.2). TanStack's row pinning keeps which rows are pinned,
// in the grid's `rowPinning` slice (so it can be controlled or saved), and the renderer draws the pinned rows in a top
// and a bottom section that stay in view. This module adds each row's pin menu, in a column of its own at the end.

import { gridRowLabel, type GridRowLabel } from "@repo/ui/components/data-table/rows/row-label";
import { DataTableRowPinMenu } from "@repo/ui/components/data-table/rows/row-pinning/data-table-row-pin-menu";
import { type RowData, rowPinningFeature } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDef } from "../../grid-types";
import { DEFAULT_ROW_PINNING_LABELS, type RowPinningLabels } from "./row-pinning-labels";

export type { GridRowPinPosition } from "./row-pinning-labels";

/** How the row pinning feature behaves. */
export interface RowPinningOptions {
  /**
   * Whether a pinned row stays pinned when the filters or the page leave it out; on by default (as in TanStack). Off
   * shows a pinned row only while it is among the rows shown.
   */
  readonly keepPinnedRows?: boolean;
  /** A row's name in its menu's name and the announcements; the first data cell's text by default. */
  readonly rowLabel?: GridRowLabel;
  readonly labels?: Partial<RowPinningLabels>;
}

/** The id of the column of pin menus. */
export const ROW_PINNING_COLUMN_ID = "rowPinning";

/** Rows pinned to the top or the bottom of the table, from a menu at each row's end. */
export function rowPinning(options: RowPinningOptions = {}): GridFeature {
  const rowLabel = options.rowLabel ?? gridRowLabel;
  return localisedGridFeature(
    (pack): RowPinningLabels => ({ ...(pack?.rowPinning ?? DEFAULT_ROW_PINNING_LABELS), ...options.labels }),
    (labels: RowPinningLabels): GridFeature => ({
      id: "rowPinning",
      requires: [],
      tableFeatures: { rowPinningFeature },
      tableOptions: {
        enableRowPinning: true,
        ...(options.keepPinnedRows === undefined ? {} : { keepPinnedRows: options.keepPinnedRows }),
      },
      slots: {
        trailingColumns: <TData extends RowData>(): readonly GridColumnDef<TData>[] => [
          {
            id: ROW_PINNING_COLUMN_ID,
            header: () => <span className="sr-only">{labels.column}</span>,
            meta: { label: labels.column, align: "end" },
            enableSorting: false,
            enableHiding: false,
            enableResizing: false,
            size: 48,
            cell: ({ row }) => <DataTableRowPinMenu row={row} labels={labels} label={rowLabel(row)} />,
          },
        ],
      },
    }),
  );
}
