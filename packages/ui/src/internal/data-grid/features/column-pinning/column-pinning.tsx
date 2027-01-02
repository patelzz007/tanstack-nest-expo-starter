// The column-pinning feature (spec §5.4 "column pinning" and "column freezing", §5.11 "sticky columns", Phase 4.1).
// TanStack's column pinning keeps the pinned ids in the `columnPinning` slice (`{ start, end }`, logical sides, so a
// right-to-left page needs nothing more) and orders the headers and cells with the start block first and the end block
// last; column sizing gives each pinned column its sticky offset (`getStart`, `getAfter`), and column visibility orders
// the body's cells as the headers are. The renderer makes pinned cells sticky on an opaque background and casts the
// shadow at each block's inner edge. This module adds the header-menu commands "Pin to start", "Pin to end" and "Unpin",
// announced; the menu gives focus back to the column's menu button wherever the column moved.
//
// Columns start pinned through the DataTable's `initialState.columnPinning` (or the controlled `columnPinning` pair),
// such as `initialState={{ columnPinning: { start: ["name"], end: ["actions"] } }}`. Pinning a group pins its leaves; a
// column opts out with `enablePinning: false`.

import { DataTableColumnPinningItems } from "@repo/ui/components/data-table/columns/data-table-column-pinning-items";
import { columnPinningFeature, columnSizingFeature, columnVisibilityFeature } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { type ColumnPinningLabels, DEFAULT_COLUMN_PINNING_LABELS } from "./column-pinning-labels";

/** How the column-pinning feature behaves. */
export interface ColumnPinningOptions {
  readonly labels?: Partial<ColumnPinningLabels>;
}

/** What the column-pinning feature tells the rest of the grid. */
export interface ColumnPinningConfig {
  readonly labels: ColumnPinningLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly columnPinning?: ColumnPinningConfig;
  }
}

/** Columns frozen at the start or the end of the table while the rest scrolls, with header-menu commands. */
export function columnPinning(options: ColumnPinningOptions = {}): GridFeature {
  return localisedGridFeature(
    (pack): ColumnPinningLabels => ({ ...(pack?.columnPinning ?? DEFAULT_COLUMN_PINNING_LABELS), ...options.labels }),
    (labels: ColumnPinningLabels): GridFeature => ({
      id: "columnPinning",
      requires: [],
      tableFeatures: { columnPinningFeature, columnSizingFeature, columnVisibilityFeature },
      tableOptions: { enableColumnPinning: true },
      config: { columnPinning: { labels } },
      slots: {
        headerMenuItems: (header, view) =>
          header.column.getCanPin() ? <DataTableColumnPinningItems header={header} view={view} labels={labels} /> : null,
      },
    }),
  );
}
