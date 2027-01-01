// The detail panel feature (spec §5.8 "detail panels", "expandable rows"; Phase 4.2). A row opens a panel below
// itself, spanning the table, with whatever the consumer renders for it. TanStack's row expanding keeps which rows are
// open (the grid's `expanded` slice, so it can be controlled or saved); `getRowCanExpand` lets a row without sub-rows
// open, and `canExpand` limits which rows have a panel. The toggle sits in a column of its own at the start.
//
// The panel shares TanStack's expanded state with `expanding()`, so a grid uses one of the two: with both, opening a
// tree row would also open its panel.

import {
  DataTableDetailPanel,
  DataTableDetailToggle,
} from "@repo/ui/components/data-table/rows/detail-panel/data-table-detail-panel";
import { gridRowLabel, type GridRowLabel, type GridRowPredicate } from "@repo/ui/components/data-table/rows/row-label";
import { type Row, type RowData, rowExpandingFeature } from "@tanstack/react-table";
import type * as React from "react";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDef, GridTableFeatures } from "../../grid-types";
import { DEFAULT_DETAIL_PANEL_LABELS, type DetailPanelLabels } from "./detail-panel-labels";

/** Renders something for one row, for any row type; read its values with `row.getValue`. */
export type GridRowRender = <TData extends RowData>(row: Row<GridTableFeatures, TData>) => React.ReactNode;

/** How the detail panel behaves. */
export interface DetailPanelOptions {
  /** The panel's content for a row. */
  readonly render: GridRowRender;
  /** Whether a row has a panel; every row by default. */
  readonly canExpand?: GridRowPredicate;
  /** A row's name in the toggle's and the panel's names; the first data cell's text by default. */
  readonly rowLabel?: GridRowLabel;
  readonly labels?: Partial<DetailPanelLabels>;
}

/** The id of the detail panel's column of toggles. */
export const DETAIL_PANEL_COLUMN_ID = "detailPanel";

/** A panel below a row, opened by a toggle at the row's start, with focus moving into it and back. */
export function detailPanel(options: DetailPanelOptions): GridFeature {
  const rowLabel = options.rowLabel ?? gridRowLabel;
  const canExpand: GridRowPredicate = options.canExpand ?? ((): boolean => true);
  return localisedGridFeature(
    (pack): DetailPanelLabels => ({ ...(pack?.detailPanel ?? DEFAULT_DETAIL_PANEL_LABELS), ...options.labels }),
    (labels: DetailPanelLabels): GridFeature => ({
      id: "detailPanel",
      requires: [],
      tableFeatures: { rowExpandingFeature },
      tableOptions: { enableExpanding: true, getRowCanExpand: canExpand },
      slots: {
        leadingColumns: <TData extends RowData>(): readonly GridColumnDef<TData>[] => [
          {
            id: DETAIL_PANEL_COLUMN_ID,
            header: () => <span className="sr-only">{labels.column}</span>,
            meta: { label: labels.column },
            enableSorting: false,
            enableHiding: false,
            enableResizing: false,
            size: 48,
            cell: ({ row }) =>
              row.getCanExpand() ? <DataTableDetailToggle row={row} labels={labels} label={rowLabel(row)} /> : null,
          },
        ],
        afterRow: (row, view) =>
          row.getCanExpand() && row.getIsExpanded() ? (
            <DataTableDetailPanel row={row} gridId={view.runtime.id} labels={labels} label={rowLabel(row)}>
              {options.render(row)}
            </DataTableDetailPanel>
          ) : null,
      },
    }),
  );
}
