// The column-visibility feature (spec §5.4 "column visibility", §5.12; Phase 2.1). TanStack's column visibility keeps
// the hidden columns in the `columnVisibility` slice and leaves them out of the headers and cells. This module adds a
// "Columns" menu in the toolbar that lists every data column in display order with a tick for each shown one, a "Show
// all" command, and a "Hide column" command in each column's header menu. A column with `enableHiding: false` is listed
// but cannot be unticked; the last visible column cannot be hidden either, so the table always keeps a column. Every
// change is announced, and a hidden column comes back from the Columns menu ("Show all" brings back every one).
//
// Columns start hidden through the DataTable's `initialState.columnVisibility` (or the controlled `columnVisibility`
// pair), such as `initialState={{ columnVisibility: { notes: false } }}`.

import { DataTableHideColumnItem } from "@repo/ui/components/data-table/column-menu/data-table-hide-column-item";
import { DataTableColumnsMenu } from "@repo/ui/components/data-table/toolbar/data-table-columns-menu";
import { columnVisibilityFeature } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { isManagedColumn } from "./column-list";
import { type ColumnVisibilityLabels, DEFAULT_COLUMN_VISIBILITY_LABELS } from "./column-visibility-labels";

/** How the column-visibility feature behaves. */
export interface ColumnVisibilityOptions {
  /** Whether each column's header menu offers "Hide column"; on by default. */
  readonly headerMenu?: boolean;
  readonly labels?: Partial<ColumnVisibilityLabels>;
}

/** What the column-visibility feature tells the rest of the grid. */
export interface ColumnVisibilityConfig {
  readonly labels: ColumnVisibilityLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly columnVisibility?: ColumnVisibilityConfig;
  }
}

/** Showing and hiding columns from a toolbar menu and each column's header menu, with a guard for the last one. */
export function columnVisibility(options: ColumnVisibilityOptions = {}): GridFeature {
  const headerMenu = options.headerMenu ?? true;
  return localisedGridFeature(
    (pack): ColumnVisibilityLabels => ({ ...(pack?.columnVisibility ?? DEFAULT_COLUMN_VISIBILITY_LABELS), ...options.labels }),
    (labels: ColumnVisibilityLabels): GridFeature => ({
      id: "columnVisibility",
      requires: [],
      tableFeatures: { columnVisibilityFeature },
      tableOptions: { enableHiding: true },
      config: { columnVisibility: { labels } },
      slots: {
        toolbarEnd: (view) => <DataTableColumnsMenu view={view} labels={labels} />,
        ...(headerMenu
          ? {
              headerMenuItems: (header, view) =>
                header.subHeaders.length === 0 && isManagedColumn(header.column) && header.column.getCanHide() ? (
                  <DataTableHideColumnItem column={header.column} view={view} labels={labels} />
                ) : null,
            }
          : {}),
      },
    }),
  );
}
