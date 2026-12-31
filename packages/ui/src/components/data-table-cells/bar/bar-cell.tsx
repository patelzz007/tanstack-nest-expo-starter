"use client";

// ============================================
// data-table-cells/bar/bar-cell.tsx — an in-cell comparison bar, from the minimum or from a zero line
// ============================================
// Spec §5.9 (bar renderer). A bar compares the cell's value with a maximum (fixed or per row); a `diverging` bar grows
// from a centre zero line, so negative values extend the other way in their own tone. An optional target tick turns it
// into a bullet chart. The track is one `img` named "950 of 1,000" (", target 900" with a target), and the visible
// value keeps its sign, so colour is never the only signal. Offsets are logical, so a right-to-left table mirrors it.

import type { CellTone, NumberFormatInput } from "@repo/ui-kit-logic";
import { formatNumberValue, formatResultText, NumberFormatSpecSchema } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { readCellNumber, readFiniteNumber } from "../progress/progress-geometry";
import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_CHART_HEIGHT_PX, CELL_CHART_WIDTH_PX, CELL_TEXT_CLASS, TONE_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";
import { barFraction, barSpan, barThickness, readBarDomain, type BarCellVariant } from "./bar-geometry";

export type { BarCellVariant } from "./bar-geometry";

/** The configuration of {@link BarCell}. */
export interface BarCellConfig<TRow> {
  /** The value at a full bar, for every row; must be above the minimum, else the cell shows the invalid placeholder. */
  readonly max: number;
  /** A per-row maximum; wins over `max` when it answers a finite number, else `max` is used. */
  readonly maxFor?: ((row: TRow) => number | null | undefined) | undefined;
  /** The value at the track's start. Default 0 for a `value` bar and `-max` for a `diverging` one. */
  readonly min?: number | undefined;
  /** Where the bar grows from. Default `value`. */
  readonly variant?: BarCellVariant | undefined;
  /** A target drawn as a tick and named, for every row. */
  readonly target?: number | undefined;
  /** A per-row target; wins over `target` when given, and `null` means that row has none. */
  readonly targetFor?: ((row: TRow) => number | null | undefined) | undefined;
  /** Whether the formatted value is shown beside the bar. Default `true`. */
  readonly showValue?: boolean | undefined;
  /** How the value, the maximum and the target are written. Default: grouped, up to two decimals. */
  readonly format?: NumberFormatInput | undefined;
  /** The bar's semantic tone, for every row. Default `info`. */
  readonly tone?: CellTone | undefined;
  /** A per-row tone; wins over `tone` when given, and `null` falls back to `info`. */
  readonly toneFor?: ((row: TRow) => CellTone | null | undefined) | undefined;
  /** The tone of a `diverging` bar below zero. Default `danger`. */
  readonly negativeTone?: CellTone | undefined;
}

/** The default tones of a bar. */
const DEFAULT_BAR_TONE: CellTone = "info";
const DEFAULT_NEGATIVE_BAR_TONE: CellTone = "danger";

/**
 * A bar cell: the value as a bar against the maximum, from the minimum or (diverging) from zero, with an optional
 * target tick and the formatted value beside it. A missing value shows the empty placeholder; text, a non-finite
 * number or a range whose maximum is not above its minimum shows the invalid one.
 */
export function BarCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, BarCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const spec = React.useMemo(() => NumberFormatSpecSchema.parse(config.format ?? {}), [config.format]);
  const variant = config.variant ?? "value";
  const max = readFiniteNumber(config.maxFor?.(row)) ?? config.max;
  const domain = readBarDomain(config.min ?? (variant === "value" ? 0 : -max), max, variant);
  const read = readCellNumber(value);
  if (read.kind !== "number") {
    return <CellPlaceholder reason={read.kind} className={className} />;
  }
  if (domain === null) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }

  const locale = format.region.locale;
  /** `amount` written in the configured number format. */
  const write = (amount: number): string => formatResultText(formatNumberValue(amount, spec, locale), String(amount));
  const valueText = formatResultText(formatNumberValue(value, spec, locale), String(read.value));
  const target = readFiniteNumber(config.targetFor === undefined ? config.target : config.targetFor(row));
  const name =
    target === null
      ? labels.bar(valueText, write(domain.max))
      : labels.progressWithTarget(valueText, write(domain.max), write(target));
  const negative = variant === "diverging" && read.value < domain.baseline;
  const positiveTone = (config.toneFor === undefined ? config.tone : config.toneFor(row)) ?? DEFAULT_BAR_TONE;
  const tone = negative ? (config.negativeTone ?? DEFAULT_NEGATIVE_BAR_TONE) : positiveTone;
  const span = barSpan(read.value, domain);
  const heightPx = CELL_CHART_HEIGHT_PX[format.density];

  return (
    <span
      data-slot="bar-cell"
      data-variant={variant}
      data-negative={negative}
      className={cn("inline-flex items-center gap-2 tabular-nums", CELL_TEXT_CLASS[format.density], className)}
    >
      <span
        role="img"
        aria-label={name}
        data-slot="bar-cell-track"
        className="relative inline-block shrink-0 overflow-hidden rounded-sm bg-muted/60"
        style={{ width: CELL_CHART_WIDTH_PX[format.density], height: barThickness(heightPx) }}
      >
        <span
          data-slot="bar-cell-fill"
          className={cn("absolute inset-y-0 rounded-sm bg-current", TONE_TEXT_CLASS[tone])}
          style={{ insetInlineStart: `${span.start * 100}%`, width: `${span.size * 100}%` }}
        />
        {variant === "diverging" ? (
          <span
            data-slot="bar-cell-zero"
            className="absolute inset-y-0 w-px bg-foreground/40"
            style={{ insetInlineStart: `calc(${barFraction(domain.baseline, domain) * 100}% - 0.5px)` }}
          />
        ) : null}
        {target === null ? null : (
          <span
            data-slot="bar-cell-target"
            className="absolute inset-y-0 w-0.5 bg-foreground"
            style={{ insetInlineStart: `calc(${barFraction(target, domain) * 100}% - 1px)` }}
          />
        )}
      </span>
      {config.showValue === false ? null : <span aria-hidden="true">{valueText}</span>}
    </span>
  );
}
