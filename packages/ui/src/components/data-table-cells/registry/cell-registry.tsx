"use client";

// ============================================
// data-table-cells/registry/cell-registry.tsx — columns name a renderer by key, with a type-checked config
// ============================================
// A column says `cellRenderer("currency", { currency: "MYR" })`; the key picks the config's type, so a typo in a key or
// a wrong option fails to compile. The specs are plain data (a key and a config), so a column definition can be
// built, saved alongside other column settings and compared, and `DataTableCell` turns one into the renderer.

import * as React from "react";

import { ActionCell, type ActionCellConfig } from "../action/action-cell";
import { AvatarCell, type AvatarCellConfig } from "../avatar/avatar-cell";
import { BadgeCell, type BadgeCellConfig } from "../badge/badge-cell";
import { BarCell, type BarCellConfig } from "../bar/bar-cell";
import { CheckCell, type CheckCellConfig } from "../check/check-cell";
import { ChipsCell, type ChipsCellConfig } from "../chips/chips-cell";
import { CurrencyCell, type CurrencyCellConfig } from "../currency/currency-cell";
import { DateCell, type DateCellConfig } from "../date/date-cell";
import { HeatmapCell, type HeatmapCellConfig } from "../heatmap/heatmap-cell";
import { LinkCell, type LinkCellConfig } from "../link/link-cell";
import { NumberCell, type NumberCellConfig } from "../number/number-cell";
import { PercentageCell, type PercentageCellConfig } from "../percentage/percentage-cell";
import { ProgressCell, type ProgressCellConfig } from "../progress/progress-cell";
import { RankCell, type RankCellConfig } from "../rank/rank-cell";
import { RatingCell, type RatingCellConfig } from "../rating/rating-cell";
import type { DataTableCellProps } from "../shared/cell-types";
import { SparklineCell, type SparklineCellConfig } from "../sparkline/sparkline-cell";
import { StatusCell, type StatusCellConfig } from "../status/status-cell";
import { StripCell, type StripCellConfig } from "../strip/strip-cell";
import { TextCell, type TextCellConfig } from "../text/text-cell";
import { TrendCell, type TrendCellConfig } from "../trend/trend-cell";

/** Every renderer's key, and the config it takes for rows of type `TRow`. */
export interface DataTableCellRendererConfigs<TRow> {
  readonly text: TextCellConfig<TRow>;
  readonly number: NumberCellConfig;
  readonly currency: CurrencyCellConfig<TRow>;
  readonly percentage: PercentageCellConfig;
  readonly progress: ProgressCellConfig<TRow>;
  readonly sparkline: SparklineCellConfig<TRow>;
  readonly bar: BarCellConfig<TRow>;
  readonly heatmap: HeatmapCellConfig<TRow>;
  readonly trend: TrendCellConfig;
  readonly status: StatusCellConfig;
  readonly badge: BadgeCellConfig<TRow>;
  readonly rating: RatingCellConfig;
  readonly date: DateCellConfig;
  readonly avatar: AvatarCellConfig<TRow>;
  readonly link: LinkCellConfig<TRow>;
  readonly action: ActionCellConfig<TRow>;
  readonly check: CheckCellConfig;
  readonly rank: RankCellConfig<TRow>;
  readonly chips: ChipsCellConfig<TRow>;
  readonly strip: StripCellConfig<TRow>;
}

/** A renderer's key. */
export type DataTableCellRendererKey = keyof DataTableCellRendererConfigs<object>;

/** The spec of one renderer: its key and its config. */
export interface CellRendererSpecOf<TRow, TKey extends DataTableCellRendererKey> {
  readonly renderer: TKey;
  readonly config: DataTableCellRendererConfigs<TRow>[TKey];
}

/** Any renderer's spec, for rows of type `TRow`: a union discriminated by `renderer`. */
export type CellRendererSpec<TRow> = {
  readonly [TKey in DataTableCellRendererKey]: CellRendererSpecOf<TRow, TKey>;
}[DataTableCellRendererKey];

/** Every renderer's key, in the order the docs list them. */
export const DATA_TABLE_CELL_RENDERER_KEYS: readonly DataTableCellRendererKey[] = [
  "text",
  "number",
  "currency",
  "percentage",
  "progress",
  "sparkline",
  "bar",
  "heatmap",
  "trend",
  "status",
  "badge",
  "rating",
  "date",
  "avatar",
  "link",
  "action",
  "check",
  "rank",
  "chips",
  "strip",
];

/** A column's renderer: `cellRenderer("progress", { max: 100, target: 90 })`. The key decides the config's type. */
export function cellRenderer<TRow, TKey extends DataTableCellRendererKey>(
  renderer: TKey,
  config: DataTableCellRendererConfigs<TRow>[TKey],
): CellRendererSpecOf<TRow, TKey> {
  return { renderer, config };
}

/** The props of {@link DataTableCell}: a spec and one cell's row and value. */
export interface DataTableCellRendererProps<TRow> extends Omit<DataTableCellProps<TRow, null>, "config"> {
  readonly spec: CellRendererSpec<TRow>;
}

/** Renders one cell with the renderer its column names (spec §5.9). */
export function DataTableCell<TRow>({ spec, ...cell }: DataTableCellRendererProps<TRow>): React.JSX.Element {
  switch (spec.renderer) {
    case "text":
      return <TextCell {...cell} config={spec.config} />;
    case "number":
      return <NumberCell {...cell} config={spec.config} />;
    case "currency":
      return <CurrencyCell {...cell} config={spec.config} />;
    case "percentage":
      return <PercentageCell {...cell} config={spec.config} />;
    case "progress":
      return <ProgressCell {...cell} config={spec.config} />;
    case "sparkline":
      return <SparklineCell {...cell} config={spec.config} />;
    case "bar":
      return <BarCell {...cell} config={spec.config} />;
    case "heatmap":
      return <HeatmapCell {...cell} config={spec.config} />;
    case "trend":
      return <TrendCell {...cell} config={spec.config} />;
    case "status":
      return <StatusCell {...cell} config={spec.config} />;
    case "badge":
      return <BadgeCell {...cell} config={spec.config} />;
    case "rating":
      return <RatingCell {...cell} config={spec.config} />;
    case "date":
      return <DateCell {...cell} config={spec.config} />;
    case "avatar":
      return <AvatarCell {...cell} config={spec.config} />;
    case "link":
      return <LinkCell {...cell} config={spec.config} />;
    case "action":
      return <ActionCell {...cell} config={spec.config} />;
    case "check":
      return <CheckCell {...cell} config={spec.config} />;
    case "rank":
      return <RankCell {...cell} config={spec.config} />;
    case "chips":
      return <ChipsCell {...cell} config={spec.config} />;
    case "strip":
      return <StripCell {...cell} config={spec.config} />;
  }
}
