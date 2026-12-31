"use client";

// ============================================
// data-table-cells/trend/trend-cell.tsx — a change, with its direction
// ============================================

import {
  formatNumberValue,
  formatPercentageValue,
  NumberFormatSpecSchema,
  PercentageFormatSpecSchema,
  sentimentOf,
  trendDirectionOf,
  type CellTone,
  type KpiPolarity,
  type KpiSentiment,
  type NumberFormatInput,
  type PercentageFormatInput,
  type TrendDirection,
} from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_ICON_CLASS, CELL_TEXT_CLASS, TONE_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";

/** How a trend cell reads and writes its change. */
export interface TrendCellConfig {
  /** `number` (default) writes the change as a number; `percent` as a percentage in percent units. */
  readonly unit?: "number" | "percent" | undefined;
  /** The number format; the sign is always shown unless the format says otherwise. */
  readonly format?: NumberFormatInput | undefined;
  /** The percentage format, for `unit: "percent"`. */
  readonly percentFormat?: PercentageFormatInput | undefined;
  /** Which way is good news: `higher` (default), `lower` or `neutral` (no colour). */
  readonly polarity?: KpiPolarity | undefined;
  /** A change no larger than this reads as steady. Default 0. */
  readonly flatTolerance?: number | undefined;
}

const DIRECTION_ICONS: Readonly<Record<TrendDirection, LucideIcon>> = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus };

const SENTIMENT_TONES: Readonly<Record<KpiSentiment, CellTone>> = { positive: "success", negative: "danger", neutral: "muted" };

/**
 * A change with an arrow (spec §5.9 "Trend: up/down/neutral"). The direction is an icon AND words for screen readers,
 * and the colour follows whether the move is good news for this column, so colour is never the only signal.
 */
export function TrendCell<TRow>({
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, TrendCellConfig>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const numberSpec = React.useMemo(
    () => NumberFormatSpecSchema.parse({ signDisplay: "exceptZero", ...config.format }),
    [config.format],
  );
  const percentSpec = React.useMemo(
    () => PercentageFormatSpecSchema.parse({ signDisplay: "exceptZero", ...config.percentFormat }),
    [config.percentFormat],
  );
  const textClass = CELL_TEXT_CLASS[format.density];
  const result =
    config.unit === "percent"
      ? formatPercentageValue(value, percentSpec, format.region.locale)
      : formatNumberValue(value, numberSpec, format.region.locale);
  const change = z.number().safeParse(value);
  if (result.kind !== "formatted" || !change.success) {
    return <CellPlaceholder reason={result.kind === "empty" ? "empty" : "invalid"} className={cn(textClass, className)} />;
  }
  const direction = trendDirectionOf(change.data, config.flatTolerance ?? 0);
  const tone = SENTIMENT_TONES[sentimentOf(direction, config.polarity ?? "higher")];
  const Icon = DIRECTION_ICONS[direction];
  return (
    <span
      data-slot="cell-trend"
      data-direction={direction}
      className={cn("inline-flex items-center gap-1 tabular-nums", textClass, TONE_TEXT_CLASS[tone], className)}
    >
      <Icon className={cn(CELL_ICON_CLASS[format.density], "shrink-0 rtl:-scale-x-100")} aria-hidden="true" />
      <span aria-hidden="true">{result.text}</span>
      <span className="sr-only">{labels.trend(direction, result.text)}</span>
    </span>
  );
}
