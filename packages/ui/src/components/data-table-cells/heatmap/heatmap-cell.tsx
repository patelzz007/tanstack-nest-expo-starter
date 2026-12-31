"use client";

// ============================================
// data-table-cells/heatmap/heatmap-cell.tsx — a value on a background tinted by how high it is
// ============================================
// Spec §5.9 (heatmap renderer). The value's formatted text sits on one of five tints of a semantic tone, chosen by
// four cut points (an even split of `min`…`max`, or the consumer's `thresholds`). The tint is never the only signal:
// the value is the visible text and the level word is in the screen-reader text ("82%, very high"). The text is
// aligned to the inline end, as numbers are, so a right-to-left table mirrors it.

import type { CellTone, NumberFormatInput, PercentageFormatInput } from "@repo/ui-kit-logic";
import {
  formatNumberValue,
  formatPercentageValue,
  formatResultText,
  NumberFormatSpecSchema,
  PercentageFormatSpecSchema,
} from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { readCellNumber } from "../progress/progress-geometry";
import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellDensity, DataTableCellProps } from "../shared/cell-types";
import { heatLevelClass, heatLevelOf, readHeatCuts } from "./heatmap-geometry";

/** The configuration of {@link HeatmapCell}. Every option has a default, so `{}` tints 0–100 in five even bands. */
export interface HeatmapCellConfig<TRow> {
  /** The bottom of the even split. Default 0. In the value's own units (a ratio for `percentage.input: "ratio"`). */
  readonly min?: number | undefined;
  /** The top of the even split; must be above `min`, else the cell shows the invalid placeholder. Default 100. */
  readonly max?: number | undefined;
  /**
   * Four ascending cut points instead of the even split: a value at or above the n-th reaches the (n+1)-th level.
   * Anything else (another count, out of order, not finite) shows the invalid placeholder.
   */
  readonly thresholds?: readonly number[] | undefined;
  /** The tint's semantic tone, for every row. Default `info`. */
  readonly tone?: CellTone | undefined;
  /** A per-row tone; wins over `tone` when given, and `null` falls back to `info`. */
  readonly toneFor?: ((row: TRow) => CellTone | null | undefined) | undefined;
  /** How the value is written when it is a plain number. Default: grouped, up to two decimals. */
  readonly format?: NumberFormatInput | undefined;
  /** Give it (`{}` for the defaults) to write the value as a percentage instead; `format` is then not used. */
  readonly percentage?: PercentageFormatInput | undefined;
}

/** The default tone of a heatmap tint. */
const DEFAULT_HEAT_TONE: CellTone = "info";

/** The tint's padding at each density, so the coloured block fits the row. */
const HEAT_PADDING_CLASS: Readonly<Record<DataTableCellDensity, string>> = {
  compact: "px-1 py-px",
  default: "px-1.5 py-0.5",
  spacious: "px-2 py-1",
};

/**
 * A heatmap cell: the formatted value on a tint whose strength is one of five levels, named with its level for screen
 * readers. A missing value shows the empty placeholder; text, a non-finite number, a range whose maximum is not above
 * its minimum or unreadable cut points show the invalid one.
 */
export function HeatmapCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, HeatmapCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const numberSpec = React.useMemo(() => NumberFormatSpecSchema.parse(config.format ?? {}), [config.format]);
  const percentSpec = React.useMemo(
    () => (config.percentage === undefined ? null : PercentageFormatSpecSchema.parse(config.percentage)),
    [config.percentage],
  );
  const cuts = readHeatCuts(config.min ?? 0, config.max ?? 100, config.thresholds);
  const read = readCellNumber(value);
  if (read.kind !== "number") {
    return <CellPlaceholder reason={read.kind} className={className} />;
  }
  if (cuts === null) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }

  const locale = format.region.locale;
  const result =
    percentSpec === null ? formatNumberValue(value, numberSpec, locale) : formatPercentageValue(value, percentSpec, locale);
  const text = formatResultText(result, String(read.value));
  const level = heatLevelOf(read.value, cuts);
  const tone = (config.toneFor === undefined ? config.tone : config.toneFor(row)) ?? DEFAULT_HEAT_TONE;

  return (
    <span
      data-slot="heatmap-cell"
      data-level={level}
      className={cn(
        "flex w-full justify-end rounded-sm tabular-nums",
        CELL_TEXT_CLASS[format.density],
        HEAT_PADDING_CLASS[format.density],
        heatLevelClass(tone, level),
        className,
      )}
    >
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{labels.heatmap(text, level)}</span>
    </span>
  );
}
