// The layout feature (spec §5.4 "column layout presets" and "reset layout"; Phase 4.1). A "Layout" menu in the toolbar
// applies a named preset, a set of the four layout slices (`columnVisibility`, `columnOrder`, `columnSizing`,
// `columnPinning`), and "Reset layout" puts all four back as the table started. The menu ticks the preset the table
// shows now. It registers no TanStack part: each slice takes effect through its own feature (column visibility,
// ordering, sizing, pinning), and a slice whose feature is off is kept but not shown.
//
// Applying a preset or resetting is a person's choice, so the slices change with the source `"user"`, as when the
// person changes them one by one: a consumer that saves the person's layout (`onStateChange`, saved views) keeps it.
//
// The way back: "Reset layout" undoes any preset and every column change since the table started; a reset is undone by
// applying the preset again (the menu shows which presets there are), and any single change by its own control.

import { findDuplicateGridIds } from "@repo/ui-kit-logic";
import { DataTableLayoutMenu } from "@repo/ui/components/data-table/toolbar/data-table-layout-menu";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { type ColumnLayoutLabels, DEFAULT_COLUMN_LAYOUT_LABELS } from "./column-layout-labels";
import type { GridLayoutPreset } from "./column-layout-state";

/** How the layout feature behaves. */
export interface ColumnLayoutOptions {
  /** The layouts a person can pick, in menu order; ids must be unique. None by default, leaving "Reset layout". */
  readonly presets?: readonly GridLayoutPreset[];
  readonly labels?: Partial<ColumnLayoutLabels>;
}

/** What the layout feature tells the rest of the grid. */
export interface ColumnLayoutConfig {
  readonly presets: readonly GridLayoutPreset[];
  readonly labels: ColumnLayoutLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly columnLayout?: ColumnLayoutConfig;
  }
}

const NO_PRESETS: readonly GridLayoutPreset[] = [];

/** Layout presets and a reset to the table's first layout. Two presets with one id throw. */
export function columnLayout(options: ColumnLayoutOptions = {}): GridFeature {
  const presets = options.presets ?? NO_PRESETS;
  const duplicates = findDuplicateGridIds(presets.map((preset: GridLayoutPreset): string => preset.id));
  if (duplicates.length > 0) {
    throw new Error(`Two layout presets have the id "${duplicates.join('", "')}". Give each preset its own id.`);
  }
  return localisedGridFeature(
    (pack): ColumnLayoutLabels => ({ ...(pack?.columnLayout ?? DEFAULT_COLUMN_LAYOUT_LABELS), ...options.labels }),
    (labels: ColumnLayoutLabels): GridFeature => ({
      id: "columnLayout",
      requires: [],
      tableFeatures: {},
      config: { columnLayout: { presets, labels } },
      slots: {
        toolbarEnd: (view) => <DataTableLayoutMenu view={view} presets={presets} labels={labels} />,
      },
    }),
  );
}
