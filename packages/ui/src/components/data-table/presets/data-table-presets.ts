// The DataTable's presets (plan 2.3, Phase 0 answer 28): feature lists for common jobs, so a consumer writes
// `features={recordsPreset()}` and passes options to the features it wants to tune. A preset is only a list: it can
// be spread with more features (`[...minimalPreset(), rowPinning()]`), and `false` leaves one of its features out.

import type { GridFeature } from "@repo/ui/internal/data-grid";
import { bulkActions, type BulkActionsOptions } from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions";
import { columnOrdering, type ColumnOrderingOptions } from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering";
import { columnSizing, type ColumnSizingOptions } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import {
  columnVisibility,
  type ColumnVisibilityOptions,
} from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility";
import { density, type DensityOptions } from "@repo/ui/internal/data-grid/features/density/density";
import { filtering, type FilteringOptions } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { globalSearch, type GlobalSearchOptions } from "@repo/ui/internal/data-grid/features/global-search/global-search";
import {
  keyboardNavigation,
  type KeyboardNavigationOptions,
} from "@repo/ui/internal/data-grid/features/keyboard-navigation/keyboard-navigation";
import { mobileCards, type MobileCardsOptions } from "@repo/ui/internal/data-grid/features/mobile-cards/mobile-cards";
import { pagination, type PaginationOptions } from "@repo/ui/internal/data-grid/features/pagination/pagination";
import { rowActions, type RowActionsOptions } from "@repo/ui/internal/data-grid/features/row-actions/row-actions";
import { rowSelection, type RowSelectionOptions } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { sorting, type SortingOptions } from "@repo/ui/internal/data-grid/features/sorting/sorting";

/** The minimal preset's options: each feature's own, or `false` to leave it out. */
export interface MinimalPresetOptions {
  readonly sorting?: SortingOptions | false;
  readonly pagination?: PaginationOptions | false;
}

/** The records preset's options. A feature on by default takes its options or `false`; the others are on when given. */
export interface RecordsPresetOptions extends MinimalPresetOptions {
  readonly globalSearch?: GlobalSearchOptions | false;
  readonly columnVisibility?: ColumnVisibilityOptions | false;
  readonly columnOrdering?: ColumnOrderingOptions | false;
  readonly columnSizing?: ColumnSizingOptions | false;
  readonly rowSelection?: RowSelectionOptions | false;
  readonly density?: DensityOptions | false;
  readonly mobileCards?: MobileCardsOptions | false;
  readonly keyboardNavigation?: KeyboardNavigationOptions | false;
  /** Column filter controls; off unless given, since they name the columns. */
  readonly filtering?: FilteringOptions;
  /** A menu of actions per row; off unless given. */
  readonly rowActions?: RowActionsOptions;
  /** Commands on the selection; off unless given, and needs `rowSelection`. */
  readonly bulkActions?: BulkActionsOptions;
}

/** The feature `make` builds from `options`, or none when they are `false` or, for an optional feature, absent. */
function featureOf<TOptions>(
  options: TOptions | false | undefined,
  make: (options: TOptions) => GridFeature,
  fallback?: TOptions,
): readonly GridFeature[] {
  if (options === false) return [];
  if (options !== undefined) return [make(options)];
  return fallback === undefined ? [] : [make(fallback)];
}

/** A table to read: sorting and pagination. */
export function minimalPreset(options: MinimalPresetOptions = {}): readonly GridFeature[] {
  return [...featureOf(options.sorting, sorting, {}), ...featureOf(options.pagination, pagination, {})];
}

/**
 * A records table (plan 2.3): search, sorting, pages, the columns menu, column reordering, resizable columns, row selection, density,
 * cards on small screens and keyboard navigation; column filters, row actions and bulk actions when given.
 */
export function recordsPreset(options: RecordsPresetOptions = {}): readonly GridFeature[] {
  return [
    // The cards come first, as a records list reads top down. Any place works: the cards are drawn in the table's place
    // inside every feature's table wrapper (`swapTable`), so the row menus' and the selection's providers hold them.
    ...featureOf(options.mobileCards, mobileCards, {}),
    ...featureOf(options.globalSearch, globalSearch, {}),
    ...featureOf(options.filtering, filtering),
    ...featureOf(options.sorting, sorting, {}),
    ...featureOf(options.pagination, pagination, {}),
    ...featureOf(options.columnVisibility, columnVisibility, {}),
    ...featureOf(options.columnOrdering, columnOrdering, {}),
    ...featureOf(options.columnSizing, columnSizing, {}),
    ...featureOf(options.rowSelection, rowSelection, {}),
    ...featureOf(options.bulkActions, bulkActions),
    ...featureOf(options.rowActions, rowActions),
    ...featureOf(options.density, density, {}),
    ...featureOf(options.keyboardNavigation, keyboardNavigation, {}),
  ];
}
