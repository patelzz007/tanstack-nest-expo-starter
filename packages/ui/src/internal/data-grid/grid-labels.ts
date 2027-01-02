// The data grid's words in one language (#51, plan 12.4): the core copy and each feature's, as the UI kit's `dataGrid`
// label family. A feature keeps its English words as the defaults of its `labels` option, so a grid with no language
// provider reads in English; under a `UiKitLabelsProvider` the grid lays the pack's words over those defaults and the
// consumer's own `labels` over the pack's (`localisedGridFeature`). The catalogues in `lib/labels/messages` translate
// every family here, and `lib/labels/data-grid-messages.ts` binds them.
//
// A new feature with words adds its labels here, its messages to the four catalogues, its binding, and builds itself
// with `localisedGridFeature`.

import type { ErrorReportLabels } from "@repo/ui-kit-logic";

import type { AggregationLabels } from "./features/aggregation/aggregation-labels";
import type { AnalyticsLabels } from "./features/analytics-panels/analytics";
import type { BulkActionsLabels } from "./features/bulk-actions/bulk-actions-labels";
import type { ColumnGroupsLabels } from "./features/column-groups/column-groups-labels";
import type { ColumnLayoutLabels } from "./features/column-layout/column-layout-labels";
import type { ColumnOrderingLabels } from "./features/column-ordering/column-ordering-labels";
import type { ColumnPinningLabels } from "./features/column-pinning/column-pinning-labels";
import type { ColumnSizingLabels } from "./features/column-sizing/column-sizing-labels";
import type { ColumnVisibilityLabels } from "./features/column-visibility/column-visibility-labels";
import type { DensityLabels } from "./features/density/density-labels";
import type { DetailPanelLabels } from "./features/detail-panel/detail-panel-labels";
import type { DraftRowsLabels } from "./features/draft-rows/draft-rows-labels";
import type { RowCommandsLabels } from "./features/draft-rows/row-commands-labels";
import type { EditingLabels } from "./features/editing/editing-labels";
import type { ExpandingLabels } from "./features/expanding/expanding-labels";
import type { ExportingLabels } from "./features/exporting/exporting-labels";
import type { FilterBuilderLabels } from "./features/filter-builder/filter-builder-labels";
import type { FilterChipsLabels } from "./features/filter-builder/filter-chips-labels";
import type { FilteringLabels } from "./features/filtering/filtering-labels";
import type { GlobalSearchLabels } from "./features/global-search/global-search-labels";
import type { GroupingLabels } from "./features/grouping/grouping-labels";
import type { ImportingLabels } from "./features/importing/importing-labels";
import type { InfiniteScrollLabels } from "./features/infinite-scroll/infinite-scroll-labels";
import type { MobileCardsLabels } from "./features/mobile-cards/mobile-cards-labels";
import type { PaginationLabels } from "./features/pagination/pagination-labels";
import type { PivotLabels } from "./features/pivoting/pivot-labels";
import type { QuickFiltersLabels } from "./features/quick-filters/quick-filters-labels";
import type { RowActionsLabels } from "./features/row-actions/row-actions-labels";
import type { RowPinningLabels } from "./features/row-pinning/row-pinning-labels";
import type { RowReorderLabels } from "./features/row-reorder/row-reorder-labels";
import type { RowSelectionLabels } from "./features/row-selection/row-selection-labels";
import type { RowStatusLabels } from "./features/row-status/row-status-labels";
import type { SavedFiltersLabels, SavedViewsLabels } from "./features/saved-views/saved-views-labels";
import type { SideSheetLabels } from "./features/side-sheet/side-sheet-labels";
import type { SortingLabels } from "./features/sorting/sorting-labels";
import type { SpreadsheetLabels } from "./features/spreadsheet/spreadsheet-labels";
import type { TotalsLabels } from "./features/totals/totals";
import type { GridLabels } from "./grid-runtime";

/** Every word of the data grid, by the part that shows it. */
export interface DataGridLabels {
  /** The core copy: the body's empty, loading and error states, and the column menu. */
  readonly grid: GridLabels;
  readonly sorting: SortingLabels;
  readonly filtering: FilteringLabels;
  /** The filter builder's dialog and button; the chips' row; the quick filters and presets. */
  readonly filterBuilder: FilterBuilderLabels;
  readonly filterChips: FilterChipsLabels;
  readonly quickFilters: QuickFiltersLabels;
  /** The saved-view picker and the saved-filter menu. */
  readonly savedViews: SavedViewsLabels;
  readonly savedFilters: SavedFiltersLabels;
  /** The export menu and dialog. */
  readonly exporting: ExportingLabels;
  /** The import dialog, and the headings of the error report it downloads. */
  readonly importing: ImportingLabels;
  readonly importReport: ErrorReportLabels;
  readonly globalSearch: GlobalSearchLabels;
  readonly pagination: PaginationLabels;
  readonly infiniteScroll: InfiniteScrollLabels;
  readonly mobileCards: MobileCardsLabels;
  readonly columnVisibility: ColumnVisibilityLabels;
  readonly columnSizing: ColumnSizingLabels;
  readonly columnPinning: ColumnPinningLabels;
  readonly columnGroups: ColumnGroupsLabels;
  readonly columnOrdering: ColumnOrderingLabels;
  readonly columnLayout: ColumnLayoutLabels;
  readonly density: DensityLabels;
  readonly rowSelection: RowSelectionLabels;
  readonly bulkActions: BulkActionsLabels;
  readonly rowActions: RowActionsLabels;
  readonly expanding: ExpandingLabels;
  readonly detailPanel: DetailPanelLabels;
  readonly sideSheet: SideSheetLabels;
  readonly rowPinning: RowPinningLabels;
  readonly rowReorder: RowReorderLabels;
  readonly draftRows: DraftRowsLabels;
  readonly rowCommands: RowCommandsLabels;
  readonly rowStatus: RowStatusLabels;
  /** Cell editing: the editors' names, what is said as edits open, save and fail, and the validation problems. */
  readonly editing: EditingLabels;
  readonly aggregation: AggregationLabels;
  readonly grouping: GroupingLabels;
  readonly totals: TotalsLabels;
  readonly pivot: PivotLabels;
  readonly analytics: AnalyticsLabels;
  /** The Spreadsheet: its toolbar, tabs, status bar, announcements, validation refusals and formula errors. */
  readonly spreadsheet: SpreadsheetLabels;
}
