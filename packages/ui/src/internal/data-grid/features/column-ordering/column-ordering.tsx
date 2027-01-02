// The column-ordering feature (spec §5.4 "column ordering", §5.12; Phase 2.1). TanStack's column ordering keeps the
// order of the unpinned columns in the `columnOrder` slice; a pinned block is ordered by `columnPinning`. This module
// adds a "Reorder" panel in the toolbar that lists the data columns block by block: each is dragged by its handle
// with dnd-kit (pointer, touch, or the keyboard: Space lifts, the arrows move, Space drops, Escape cancels, with
// screen-reader instructions and announcements), or moved with its Move up and Move down buttons. A column moves only
// within its block, so pinned columns stay pinned. "Reset order" puts the order back as the table started, and the
// header menu offers "Move left" and "Move right" past the next visible column.

import { canMoveColumn, DataTableMoveColumnItems } from "@repo/ui/components/data-table/column-menu/data-table-move-column-items";
import { DataTableColumnOrderPanel } from "@repo/ui/components/data-table/toolbar/data-table-column-order-panel";
import { columnOrderingFeature } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { isManagedColumn } from "../column-visibility/column-list";
import { type ColumnOrderingLabels, DEFAULT_COLUMN_ORDERING_LABELS } from "./column-ordering-labels";

/** How the column-ordering feature behaves. */
export interface ColumnOrderingOptions {
  /** Whether each column's header menu offers "Move left" and "Move right"; on by default. */
  readonly headerMenu?: boolean;
  /**
   * The reading direction, which says which way "Move left" goes; read from the nearest `dir` attribute when a
   * header menu opens otherwise.
   */
  readonly direction?: "ltr" | "rtl";
  readonly labels?: Partial<ColumnOrderingLabels>;
}

/** What the column-ordering feature tells the rest of the grid. */
export interface ColumnOrderingConfig {
  readonly labels: ColumnOrderingLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly columnOrdering?: ColumnOrderingConfig;
  }
}

/** Reordering columns by dragging, by keyboard and by buttons, each within its pinned block. */
export function columnOrdering(options: ColumnOrderingOptions = {}): GridFeature {
  const { direction } = options;
  return localisedGridFeature(
    (pack): ColumnOrderingLabels => ({ ...(pack?.columnOrdering ?? DEFAULT_COLUMN_ORDERING_LABELS), ...options.labels }),
    (labels: ColumnOrderingLabels): GridFeature => ({
      id: "columnOrdering",
      requires: [],
      tableFeatures: { columnOrderingFeature },
      config: { columnOrdering: { labels } },
      slots: {
        toolbarEnd: (view) => <DataTableColumnOrderPanel view={view} labels={labels} />,
        ...((options.headerMenu ?? true)
          ? {
              headerMenuItems: (header, view) =>
                header.subHeaders.length === 0 && isManagedColumn(header.column) && canMoveColumn(view, header.column) ? (
                  <DataTableMoveColumnItems column={header.column} view={view} labels={labels} direction={direction} />
                ) : null,
            }
          : {}),
      },
    }),
  );
}
