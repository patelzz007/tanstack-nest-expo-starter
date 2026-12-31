// @repo/ui/components/data-table (#51, ADR-0031): the component, its types, and the port types a consumer implements.

export { DataTable, type DataTableColumnDef, type DataTableFeature, type DataTableProps } from "./data-table";
export type { GridColumnMeta, GridFeatureConfig, GridFeatureContext } from "@repo/ui/internal/data-grid";
export {
  DEFAULT_SORTING_LABELS,
  gridSortFn,
  sorting,
  type GridSortValue,
  type SortingConfig,
  type SortingLabels,
  type SortingOptions,
} from "@repo/ui/internal/data-grid";
export type {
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
  GridRowSelection,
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
