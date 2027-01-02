// ============================================
// components/data-table-cells/data-table-cells.tsx — the cell renderers' public entry
// ============================================
// Import from `@repo/ui/components/data-table-cells/data-table-cells`. Each renderer lives in its own folder; the
// registry (`cellRenderer`, `DataTableCell`) lets a column name one by key with a type-checked config. See
// packages/ui/docs/data-grid/RENDERERS.md.

export { ActionCell, type ActionCellConfig, type DataTableCellAction } from "./action/action-cell";
export { AvatarCell, type AvatarCellConfig } from "./avatar/avatar-cell";
export { BadgeCell, type BadgeCellConfig } from "./badge/badge-cell";
export {
  BarCell,
  MAX_BAR_SEGMENTS,
  MAX_BULLET_BANDS,
  type BarBulletCellConfig,
  type BarCellConfig,
  type BarCellVariant,
  type BarSegment,
  type BarScaleConfig,
  type BarSplitCellConfig,
  type BarStackedCellConfig,
  type BarValueCellConfig,
  type BulletBand,
} from "./bar/bar-cell";
export { CheckCell, type CheckAnswer, type CheckCellConfig } from "./check/check-cell";
export { ChipsCell, MAX_CELL_CHIPS, type CellChip, type ChipsCellConfig } from "./chips/chips-cell";
export { CurrencyCell, type CurrencyCellConfig } from "./currency/currency-cell";
export { DateCell, type DateCellConfig } from "./date/date-cell";
export { HeatmapCell, type HeatmapCellConfig } from "./heatmap/heatmap-cell";
export { LinkCell, type LinkCellConfig } from "./link/link-cell";
export { NumberCell, type NumberCellConfig } from "./number/number-cell";
export { PercentageCell, type PercentageCellConfig } from "./percentage/percentage-cell";
export { ProgressCell, type ProgressCellConfig, type ProgressCellVariant } from "./progress/progress-cell";
export { RankCell, type RankCellConfig, type RankMedal } from "./rank/rank-cell";
export { RatingCell, type RatingCellConfig } from "./rating/rating-cell";
export {
  cellRenderer,
  DATA_TABLE_CELL_RENDERER_KEYS,
  DataTableCell,
  type CellRendererSpec,
  type CellRendererSpecOf,
  type DataTableCellRendererConfigs,
  type DataTableCellRendererKey,
  type DataTableCellRendererProps,
} from "./registry/cell-registry";
export {
  cellEditor,
  DATA_TABLE_CELL_EDITOR_KEYS,
  type BooleanEditorConfig,
  type CellEditorSpec,
  type CellEditorSpecOf,
  type CustomEditorConfig,
  type DataTableCellEditorConfigs,
  type DataTableCellEditorKey,
  type DateEditorConfig,
  type MoneyEditorConfig,
  type MultiSelectEditorConfig,
  type NumberEditorConfig,
  type PercentEditorConfig,
  type SelectEditorConfig,
  type TextEditorConfig,
} from "./editors/cell-editor-behaviour";
export { draftValueOf } from "./editors/cell-editor-registry";
export type { DataTableCellEditorProps, DataTableEditRow, DataTableEditSurface } from "./editors/cell-editor-types";
export {
  DataTableCellFormatProvider,
  useDataTableCellFormat,
  useViewerDisplayRegion,
  type DataTableCellFormat,
  type DataTableCellFormatProviderProps,
} from "./shared/cell-format-context";
export { DEFAULT_DATA_TABLE_CELL_LABELS, type DataTableCellLabels, type HeatLevel } from "./shared/cell-labels";
export { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity, type DataTableCellProps } from "./shared/cell-types";
export { safeImageSource, safeLinkHref, type SafeUrl } from "./shared/safe-url";
export {
  SparklineCell,
  MAX_DOT_MATRIX_ROWS,
  type SparklineBaseConfig,
  type SparklineCellConfig,
  type SparklineCellVariant,
  type SparklineDotMatrixCellConfig,
  type SparklineRangeBandCellConfig,
  type SparklineSeriesCellConfig,
  type SparklineSeriesVariant,
} from "./sparkline/sparkline-cell";
export { StatusCell, type StatusCellConfig, type StatusCellOption } from "./status/status-cell";
export {
  StripCell,
  type StripCellConfig,
  type StripCellVariant,
  type StripImage,
  type StripImagesCellConfig,
  type StripSpanCellConfig,
  type StripSwarmCellConfig,
  type StripTile,
  type StripTileFill,
  type StripTilesCellConfig,
} from "./strip/strip-cell";
export { TextCell, type TextCellConfig } from "./text/text-cell";
export { TrendCell, type TrendCellConfig } from "./trend/trend-cell";
