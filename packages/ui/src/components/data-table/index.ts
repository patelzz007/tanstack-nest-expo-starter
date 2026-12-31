// @repo/ui/components/data-table (#51, ADR-0031): the component, its features, the presets that bundle them, and the
// port and command types a consumer implements. Each feature is a registration function passed in `features`; only
// the listed ones are registered with TanStack Table.

export {
  DataTable,
  type DataTableColumnDef,
  type DataTableFeature,
  type DataTableProps,
  type DataTableStateProps,
} from "./data-table";
export { minimalPreset, recordsPreset, type MinimalPresetOptions, type RecordsPresetOptions } from "./presets/data-table-presets";
export { DataTableDateText } from "./columns/data-table-date-text";
export type { DataTableCardsBreakpoint } from "./cards/data-table-cards";
export type {
  GridColumnMeta,
  GridDensity,
  GridFeatureConfig,
  GridFeatureContext,
  GridLabels,
  GridSelectionModel,
  GridState,
} from "@repo/ui/internal/data-grid";

// Reading and sorting.
export {
  gridSortFn,
  sorting,
  type GridSortValue,
  type SortingConfig,
  type SortingOptions,
} from "@repo/ui/internal/data-grid/features/sorting/sorting";
export { DEFAULT_SORTING_LABELS, type SortingLabels } from "@repo/ui/internal/data-grid/features/sorting/sorting-labels";
export {
  DEFAULT_FILTER_DEBOUNCE_MS,
  filtering,
  type FilteringConfig,
  type FilteringOptions,
  type GridColumnFilterEditor,
  type GridColumnFilterEntry,
  type GridFilterOption,
} from "@repo/ui/internal/data-grid/features/filtering/filtering";
export { DEFAULT_FILTERING_LABELS, type FilteringLabels } from "@repo/ui/internal/data-grid/features/filtering/filtering-labels";
export {
  dateRangeOfDays,
  daysOfDateRange,
  filterFn_gridDateRange,
  gridColumnFilterFn,
  GridDateRangeFilterSchema,
  GridSetFilterSchema,
  type GridDateRangeFilter,
  type GridDayRange,
} from "@repo/ui/internal/data-grid/features/filtering/filter-values";
export {
  DEFAULT_SEARCH_DEBOUNCE_MS,
  globalSearch,
  type GlobalSearchConfig,
  type GlobalSearchOptions,
} from "@repo/ui/internal/data-grid/features/global-search/global-search";
export {
  DEFAULT_GLOBAL_SEARCH_LABELS,
  type GlobalSearchLabels,
} from "@repo/ui/internal/data-grid/features/global-search/global-search-labels";

// Pages.
export {
  DEFAULT_PAGE_SIZES,
  pagination,
  type PaginationConfig,
  type PaginationOptions,
} from "@repo/ui/internal/data-grid/features/pagination/pagination";
export {
  DEFAULT_PAGINATION_LABELS,
  type PaginationLabels as DataTablePaginationLabels,
} from "@repo/ui/internal/data-grid/features/pagination/pagination-labels";
export {
  DEFAULT_INFINITE_SCROLL_MARGIN,
  infiniteScroll,
  type InfiniteScrollConfig,
  type InfiniteScrollOptions,
} from "@repo/ui/internal/data-grid/features/infinite-scroll/infinite-scroll";
export {
  DEFAULT_INFINITE_SCROLL_LABELS,
  type InfiniteScrollLabels,
} from "@repo/ui/internal/data-grid/features/infinite-scroll/infinite-scroll-labels";

// Columns.
export {
  columnVisibility,
  type ColumnVisibilityConfig,
  type ColumnVisibilityOptions,
} from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility";
export {
  DEFAULT_COLUMN_VISIBILITY_LABELS,
  type ColumnVisibilityLabels,
} from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility-labels";
export {
  columnSizing,
  type ColumnSizingConfig,
  type ColumnSizingOptions,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
export {
  DEFAULT_COLUMN_SIZING_LABELS,
  type ColumnSizingLabels,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-labels";
export {
  columnPinning,
  type ColumnPinningConfig,
  type ColumnPinningOptions,
} from "@repo/ui/internal/data-grid/features/column-pinning/column-pinning";
export {
  DEFAULT_COLUMN_PINNING_LABELS,
  type ColumnPinningLabels,
} from "@repo/ui/internal/data-grid/features/column-pinning/column-pinning-labels";
export {
  columnGroups,
  type ColumnGroupsConfig,
  type ColumnGroupsOptions,
} from "@repo/ui/internal/data-grid/features/column-groups/column-groups";
export {
  DEFAULT_COLUMN_GROUPS_LABELS,
  type ColumnGroupsLabels,
} from "@repo/ui/internal/data-grid/features/column-groups/column-groups-labels";
export { collapseGridColumnGroups } from "@repo/ui/internal/data-grid/features/column-groups/column-groups-collapse";
export {
  createDataTableColumnHelper,
  readDynamicField,
  withAccess,
  type DataTableColumnHelper,
  type GridComputedColumn,
  type GridComputedValue,
  type GridDynamicField,
  type GridDynamicKind,
  type GridDynamicOptions,
  type GridDynamicValue,
  type GridTemplateColumn,
} from "@repo/ui/internal/data-grid/features/column-helpers/column-helpers";
export {
  GRID_COLUMN_MAX_DEPTH,
  gridColumnDefId,
  isGridGroupColumnDef,
  type GridGroupColumnDef,
} from "@repo/ui/internal/data-grid/features/column-helpers/column-defs";

export {
  columnOrdering,
  type ColumnOrderingConfig,
  type ColumnOrderingOptions,
} from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering";
export {
  DEFAULT_COLUMN_ORDERING_LABELS,
  type ColumnOrderingLabels,
} from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering-labels";
export type { GridColumnBlock } from "@repo/ui/internal/data-grid/features/column-ordering/column-order";
export {
  columnLayout,
  type ColumnLayoutConfig,
  type ColumnLayoutOptions,
} from "@repo/ui/internal/data-grid/features/column-layout/column-layout";
export {
  DEFAULT_COLUMN_LAYOUT_LABELS,
  type ColumnLayoutLabels,
} from "@repo/ui/internal/data-grid/features/column-layout/column-layout-labels";
export type { GridColumnLayout, GridLayoutPreset } from "@repo/ui/internal/data-grid/features/column-layout/column-layout-state";

// Rows.
export {
  ROW_SELECTION_COLUMN_ID,
  rowSelection,
  type RowSelectionOptions,
} from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
export type {
  GridRowLabel,
  GridRowPredicate,
  RowSelectionConfig,
  RowSelectionMode,
} from "@repo/ui/internal/data-grid/features/row-selection/row-selection-config";
export {
  DEFAULT_ROW_SELECTION_LABELS,
  formatRowCount,
  type RowSelectionLabels,
} from "@repo/ui/internal/data-grid/features/row-selection/row-selection-labels";
export { bulkActions, type BulkActionsOptions } from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions";
export type { BulkAction, BulkActionsConfig } from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions-config";
export {
  DEFAULT_BULK_ACTIONS_LABELS,
  type BulkActionsLabels,
} from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions-labels";
export { newGridCommandId } from "@repo/ui/internal/data-grid/features/bulk-actions/grid-command-id";
export {
  ROW_ACTIONS_COLUMN_ID,
  rowActions,
  type RowActionsOptions,
} from "@repo/ui/internal/data-grid/features/row-actions/row-actions";
export type { RowAction, RowActionsConfig } from "@repo/ui/internal/data-grid/features/row-actions/row-actions-config";
export {
  DEFAULT_ROW_ACTIONS_LABELS,
  type RowActionsLabels,
} from "@repo/ui/internal/data-grid/features/row-actions/row-actions-labels";
export {
  expanding,
  gridTreePositionOf,
  type ExpandingConfig,
  type ExpandingOptions,
} from "@repo/ui/internal/data-grid/features/expanding/expanding";
export { DEFAULT_EXPANDING_LABELS, type ExpandingLabels } from "@repo/ui/internal/data-grid/features/expanding/expanding-labels";
export {
  DETAIL_PANEL_COLUMN_ID,
  detailPanel,
  type DetailPanelOptions,
  type GridRowRender,
} from "@repo/ui/internal/data-grid/features/detail-panel/detail-panel";
export {
  DEFAULT_DETAIL_PANEL_LABELS,
  type DetailPanelLabels,
} from "@repo/ui/internal/data-grid/features/detail-panel/detail-panel-labels";
export {
  SIDE_SHEET_COLUMN_ID,
  sideSheet,
  type SideSheetOptions,
} from "@repo/ui/internal/data-grid/features/side-sheet/side-sheet";
export {
  DEFAULT_SIDE_SHEET_LABELS,
  type SideSheetLabels,
} from "@repo/ui/internal/data-grid/features/side-sheet/side-sheet-labels";
export {
  ROW_PINNING_COLUMN_ID,
  rowPinning,
  type RowPinningOptions,
} from "@repo/ui/internal/data-grid/features/row-pinning/row-pinning";
export {
  DEFAULT_ROW_PINNING_LABELS,
  type GridRowPinPosition,
  type RowPinningLabels,
} from "@repo/ui/internal/data-grid/features/row-pinning/row-pinning-labels";
export {
  ROW_REORDER_COLUMN_ID,
  rowReorder,
  type RowReorderOptions,
} from "@repo/ui/internal/data-grid/features/row-reorder/row-reorder";
export {
  DEFAULT_ROW_REORDER_LABELS,
  type RowReorderLabels,
} from "@repo/ui/internal/data-grid/features/row-reorder/row-reorder-labels";
export { draftRows, type DraftRowsOptions } from "@repo/ui/internal/data-grid/features/draft-rows/draft-rows";
export {
  DEFAULT_DRAFT_ROWS_LABELS,
  type DraftRowsLabels,
} from "@repo/ui/internal/data-grid/features/draft-rows/draft-rows-labels";
export type { GridRowCommand } from "@repo/ui/internal/data-grid/features/draft-rows/row-commands-state";
export type { GridDraft } from "@repo/ui/internal/data-grid/features/draft-rows/draft-rows-state";
export {
  ROW_COMMANDS_COLUMN_ID,
  rowCommands,
  type RowCommandsOptions,
} from "@repo/ui/internal/data-grid/features/draft-rows/row-commands";
export {
  DEFAULT_ROW_COMMANDS_LABELS,
  type RowCommandsLabels,
} from "@repo/ui/internal/data-grid/features/draft-rows/row-commands-labels";
export {
  ROW_STATUS_COLUMN_ID,
  rowStatus,
  type GridRowStatusOf,
  type RowStatusOptions,
} from "@repo/ui/internal/data-grid/features/row-status/row-status";
export {
  DEFAULT_ROW_STATUS_LABELS,
  type GridRowStatus,
  type RowStatusLabels,
} from "@repo/ui/internal/data-grid/features/row-status/row-status-labels";

// The table as a whole.
export { density, type DensityConfig, type DensityOptions } from "@repo/ui/internal/data-grid/features/density/density";
export { DEFAULT_DENSITY_LABELS, type DensityLabels } from "@repo/ui/internal/data-grid/features/density/density-labels";
export {
  mobileCards,
  type MobileCardsConfig,
  type MobileCardsOptions,
} from "@repo/ui/internal/data-grid/features/mobile-cards/mobile-cards";
export {
  keyboardNavigation,
  type KeyboardNavigationConfig,
  type KeyboardNavigationOptions,
} from "@repo/ui/internal/data-grid/features/keyboard-navigation/keyboard-navigation";
export {
  virtualization,
  type VirtualColumnsOptions,
  type VirtualizationConfig,
  type VirtualizationOptions,
  type VirtualRowsOptions,
} from "@repo/ui/internal/data-grid/features/virtualization/virtualization";

// Ports, commands and results (ADR-0034): a consumer implements the ports; the grid sends the commands.
export type {
  GridAllMatchingTarget,
  GridBulkActionCommand,
  GridCallOptions,
  GridClipboard,
  GridClock,
  GridCommandBase,
  GridCommandPort,
  GridCommandResult,
  GridLoadError,
  GridPreferencesStore,
  GridQueryCapabilities,
  GridQueryPort,
  GridRecordCommand,
  GridRecordTarget,
  GridRowActionCommand,
  GridRowCreateCommand,
  GridRowDeleteCommand,
  GridRowDuplicateCommand,
  GridRowMoveCommand,
  GridRowRestoreCommand,
  GridRowSelection,
  GridRowsTarget,
  GridTimeZoneSource,
  GridWarning,
  GridWarnings,
} from "@repo/ui-kit-logic";

// The analytics features (spec §5.5): grouping, aggregation and totals, drawn by the analytics view.
export {
  DATA_TABLE_ANALYTICS_SLICES,
  type DataTableAnalyticsProps,
  type DataTableAnalyticsSlice,
  type DataTableAnalyticsState,
  type GroupFilterState,
  type GroupingLevelState,
  type GroupLevelSort,
} from "@repo/ui/internal/data-grid/features/analytics/analytics-state";
export {
  aggregation,
  type AggregationConfig,
  type AggregationInput,
  type AggregationOptions,
  type MeasureOptions,
} from "@repo/ui/internal/data-grid/features/aggregation/aggregation";
export {
  DEFAULT_AGGREGATION_LABELS,
  type AggregationLabels,
} from "@repo/ui/internal/data-grid/features/aggregation/aggregation-labels";
export { grouping, type GroupingConfig, type GroupingOptions } from "@repo/ui/internal/data-grid/features/grouping/grouping";
export { DEFAULT_GROUPING_LABELS, type GroupingLabels } from "@repo/ui/internal/data-grid/features/grouping/grouping-labels";
export {
  DEFAULT_TOTALS_LABELS,
  totals,
  type SubtotalPlacement,
  type TotalsConfig,
  type TotalsLabels,
  type TotalsOptions,
} from "@repo/ui/internal/data-grid/features/totals/totals";
export {
  conditionalFormatting,
  type ConditionalFormattingConfig,
  type ConditionalFormattingOptions,
  type ConditionRow,
} from "@repo/ui/internal/data-grid/features/conditional-formatting/conditional-formatting";
export {
  pivoting,
  type DataTableView,
  type PivotingConfig,
  type PivotingOptions,
} from "@repo/ui/internal/data-grid/features/pivoting/pivoting";
export { DEFAULT_PIVOT_LABELS, type PivotLabels } from "@repo/ui/internal/data-grid/features/pivoting/pivot-labels";
export {
  pivotOfSaved,
  savedPivotOf,
  usePersistedPivot,
  type PersistedPivot,
} from "@repo/ui/components/data-table/pivot/pivot-preferences";
export {
  analytics,
  DEFAULT_ANALYTICS_LABELS,
  type AnalyticsChartOptions,
  type AnalyticsConfig,
  type AnalyticsLabels,
  type AnalyticsOptions,
  type DataTableKpi,
} from "@repo/ui/internal/data-grid/features/analytics-panels/analytics";
export { analyticsCell, type AnalyticsCellContext } from "@repo/ui/components/data-table/analytics/analytics-cell";
export {
  analyticsPreset,
  pivotPreset,
  type AnalyticsPresetOptions,
  type PivotPresetOptions,
} from "@repo/ui/components/data-table/analytics/presets";
