// The row-selection feature (spec §5.8, Phase 2.1, answer 56). TanStack's row selection does the ticking: per-row
// rules, the page's "all" and "some" states, and range selection with Shift over the rows in display order. The slice
// is the grid's `GridRowSelection` (picked ids, or every row the query matches minus the unticked ones), changed only
// through the grid's selection model, so a selection survives paging and a new search resets it. This module adds the
// leading checkbox column, the banner that turns "all on this page" into "all N matching", and polite announcements.

import {
  DataTableRowCheckbox,
  DataTableSelectPageCheckbox,
} from "@repo/ui/components/data-table/selection/data-table-select-checkbox";
import { DataTableSelectionAnnouncer } from "@repo/ui/components/data-table/selection/data-table-selection-announcer";
import { DataTableSelectionBanner } from "@repo/ui/components/data-table/selection/data-table-selection-banner";
import { type RowData, rowSelectionFeature } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDef } from "../../grid-types";
import {
  type GridRowLabel,
  type GridRowPredicate,
  rowIdLabel,
  type RowSelectionConfig,
  type RowSelectionMode,
} from "./row-selection-config";
import { DEFAULT_ROW_SELECTION_LABELS, type RowSelectionLabels } from "./row-selection-labels";

/** The id of the checkbox column the feature adds before the consumer's columns. */
export const ROW_SELECTION_COLUMN_ID = "__select";

/** How the row-selection feature behaves. */
export interface RowSelectionOptions {
  /** One row at a time, or several (the default), with "select all" and Shift ranges. */
  readonly mode?: RowSelectionMode;
  /** Whether a row can be selected; every row by default. A row that cannot keeps a disabled checkbox. */
  readonly enableRow?: GridRowPredicate;
  /** A row's name in its checkbox's accessible name ("Select row Chen"); the row's id by default. */
  readonly rowLabel?: GridRowLabel;
  readonly labels?: Partial<RowSelectionLabels>;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly rowSelection?: RowSelectionConfig;
  }
}

/** The leading column of checkboxes, for any row type. */
function selectionColumn<TData extends RowData>(config: RowSelectionConfig): GridColumnDef<TData> {
  return {
    id: ROW_SELECTION_COLUMN_ID,
    header: ({ table }) => <DataTableSelectPageCheckbox table={table} config={config} />,
    cell: ({ row }) => <DataTableRowCheckbox row={row} config={config} />,
    enableSorting: false,
    enableHiding: false,
    enableResizing: false,
    enableGlobalFilter: false,
    enableColumnFilter: false,
    size: 40,
    meta: { label: config.labels.column },
  };
}

/** Selecting rows with a checkbox column: one, several, a Shift range, the page, or every matching row. */
export function rowSelection(options: RowSelectionOptions = {}): GridFeature {
  const mode = options.mode ?? "multiple";
  return localisedGridFeature(
    (pack): RowSelectionLabels => ({ ...(pack?.rowSelection ?? DEFAULT_ROW_SELECTION_LABELS), ...options.labels }),
    (labels: RowSelectionLabels): GridFeature => {
      const config: RowSelectionConfig = { mode, rowLabel: options.rowLabel ?? rowIdLabel, labels };
      return {
        id: "rowSelection",
        requires: [],
        tableFeatures: { rowSelectionFeature },
        tableOptions: {
          enableRowSelection: options.enableRow ?? true,
          enableMultiRowSelection: mode === "multiple",
        },
        config: { rowSelection: config },
        slots: {
          leadingColumns: <TData extends RowData>(): readonly GridColumnDef<TData>[] => [selectionColumn<TData>(config)],
          ...(mode === "multiple" ? { aboveTable: (view) => <DataTableSelectionBanner view={view} labels={labels} /> } : {}),
          wrapTable: (children, view) => (
            <DataTableSelectionAnnouncer view={view} labels={labels}>
              {children}
            </DataTableSelectionAnnouncer>
          ),
        },
      };
    },
  );
}
