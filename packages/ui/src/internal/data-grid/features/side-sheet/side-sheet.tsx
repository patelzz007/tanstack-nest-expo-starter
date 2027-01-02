// The side sheet feature (spec §5.8 "side sheets"). A button at each row's end opens that row in the kit's `Sheet`, in
// the grid's overlay, with whatever the consumer renders for it; one row at a time, focus back on the button on close.
// Which row is open is the feature's own state for the table (a per-table store, not a state slice).

import { gridRowLabel, type GridRowLabel } from "@repo/ui/components/data-table/rows/row-label";
import {
  CLOSED_ROW_SHEET,
  DataTableRowSheet,
  DataTableRowSheetOpener,
  type DataTableRowSheetRender,
  type DataTableRowSheetState,
} from "@repo/ui/components/data-table/rows/side-sheet/data-table-row-sheet";
import { createGridTableStores } from "@repo/ui/components/data-table/rows/table-store";
import type { RowData } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDef } from "../../grid-types";
import { DEFAULT_SIDE_SHEET_LABELS, type SideSheetLabels } from "./side-sheet-labels";

export type { DataTableRowSheetRender } from "@repo/ui/components/data-table/rows/side-sheet/data-table-row-sheet";

/** How the side sheet behaves. */
export interface SideSheetOptions {
  /** The sheet's content for a row; `close` closes the sheet, such as after a save. */
  readonly render: DataTableRowSheetRender;
  /** The sheet's title for a row; the row's name by default. */
  readonly title?: GridRowLabel;
  /** A row's name in its open button's name; the first data cell's text by default. */
  readonly rowLabel?: GridRowLabel;
  readonly labels?: Partial<SideSheetLabels>;
}

/** The id of the column of open buttons. */
export const SIDE_SHEET_COLUMN_ID = "sideSheet";

/** One row at a time in a side sheet, opened from a button at the row's end. */
export function sideSheet(options: SideSheetOptions): GridFeature {
  const rowLabel = options.rowLabel ?? gridRowLabel;
  const title = options.title ?? rowLabel;
  const stores = createGridTableStores<DataTableRowSheetState>(() => CLOSED_ROW_SHEET);
  return localisedGridFeature(
    (pack): SideSheetLabels => ({ ...(pack?.sideSheet ?? DEFAULT_SIDE_SHEET_LABELS), ...options.labels }),
    (labels: SideSheetLabels): GridFeature => ({
      id: "sideSheet",
      requires: [],
      tableFeatures: {},
      slots: {
        trailingColumns: <TData extends RowData>(): readonly GridColumnDef<TData>[] => [
          {
            id: SIDE_SHEET_COLUMN_ID,
            header: () => <span className="sr-only">{labels.column}</span>,
            meta: { label: labels.column, align: "end" },
            enableSorting: false,
            enableHiding: false,
            enableResizing: false,
            size: 48,
            cell: ({ row, table }) => (
              <DataTableRowSheetOpener row={row} store={stores.of(table.store)} labels={labels} label={rowLabel(row)} />
            ),
          },
        ],
        overlay: (view) => (
          <DataTableRowSheet
            view={view}
            store={stores.of(view.table.store)}
            labels={labels}
            title={(row) => title(row)}
            render={options.render}
          />
        ),
      },
    }),
  );
}
