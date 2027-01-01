"use client";

// ============================================
// data-table-cells/progress/progress-cell.tsx — a value's progress through a range, as a bar, a ring or a gauge
// ============================================
// Spec §5.9 (progress renderer): a value between `min` and `max`, with an optional target tick, as a bar, a ring or a
// gauge (PRESETS.md's half-ring variant, ours: SLO Reliability Index, Store KPI Board). The mark is a
// `progressbar`, so assistive technology hears the real value ("130 of 100, target 90") even when the drawing is
// clamped. Colour is a semantic tone and never the only signal: the value is in the name and, by default, beside the
// mark. The bar starts at the inline start, so it fills from the right in a right-to-left table; the ring and
// the gauge are mirrored.

import type { CellTone, NumberFormatInput } from "@repo/ui-kit-logic";
import { formatNumberValue, formatResultText, NumberFormatSpecSchema } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { perRowOption, readCellNumber, readFiniteNumber } from "../shared/cell-number";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_CHART_HEIGHT_PX, CELL_CHART_WIDTH_PX, CELL_TEXT_CLASS, TONE_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";
import {
  gaugeArcPath,
  gaugeGeometry,
  gaugeTick,
  progressFraction,
  progressTrackThickness,
  readProgressRange,
  ringGeometry,
  ringTick,
  type ProgressRange,
} from "./progress-geometry";

/**
 * `bar` a horizontal bar beside the value (the default); `ring` a small ring, for narrow columns; `gauge` a half ring
 * that fills from left to right, for a level against a scale (a budget left, a goal pace).
 */
export type ProgressCellVariant = "bar" | "ring" | "gauge";

/** The configuration of {@link ProgressCell}. Every option has a default, so `{}` draws a 0–100 bar. */
export interface ProgressCellConfig<TRow> {
  /** The value at an empty mark. Default 0. */
  readonly min?: number | undefined;
  /** The value at a full mark; must be above `min`, else the cell shows the invalid placeholder. Default 100. */
  readonly max?: number | undefined;
  /** A target drawn as a tick and named ("75 of 100, target 90"), for every row. */
  readonly target?: number | undefined;
  /** A per-row target; wins over `target` when given, and `null` means that row has none. */
  readonly targetFor?: ((row: TRow) => number | null | undefined) | undefined;
  /** The mark's shape. Default `bar`. */
  readonly variant?: ProgressCellVariant | undefined;
  /** Whether the formatted value is shown beside the mark. Default `true`. */
  readonly showValue?: boolean | undefined;
  /** The mark's semantic tone, for every row. Default `info`. */
  readonly tone?: CellTone | undefined;
  /** A per-row tone, e.g. from a conditional rule; wins over `tone` when given, and `null` falls back to `info`. */
  readonly toneFor?: ((row: TRow) => CellTone | null | undefined) | undefined;
  /** How the value, the maximum and the target are written. Default: grouped, up to two decimals. */
  readonly format?: NumberFormatInput | undefined;
}

/** The default tone of a progress mark. */
const DEFAULT_PROGRESS_TONE: CellTone = "info";

/** The props of the drawn mark, shared by both variants. */
interface ProgressMarkProps {
  readonly fraction: number;
  readonly targetFraction: number | null;
  readonly heightPx: number;
  readonly toneClass: string;
}

/** The bar: a muted track, a toned fill from the inline start, and the target as a thin tick. */
function ProgressBarMark({ fraction, targetFraction, toneClass }: ProgressMarkProps): React.JSX.Element {
  return (
    <>
      <span
        data-slot="cell-progress-indicator"
        className={cn("absolute inset-y-0 start-0 rounded-full bg-current forced-colors:bg-[CanvasText]", toneClass)}
        style={{ width: `${fraction * 100}%` }}
      />
      {targetFraction === null ? null : (
        <span
          data-slot="cell-progress-target"
          className="absolute inset-y-0 w-0.5 bg-foreground forced-colors:bg-[CanvasText]"
          style={{ insetInlineStart: `calc(${targetFraction * 100}% - 1px)` }}
        />
      )}
    </>
  );
}

/** The ring: a muted circle, a toned arc from the top, and the target as a tick across the stroke. */
function ProgressRingMark({ fraction, targetFraction, heightPx, toneClass }: ProgressMarkProps): React.JSX.Element {
  const ring = ringGeometry(heightPx);
  const tick = targetFraction === null ? null : ringTick(ring, targetFraction);
  return (
    <svg
      aria-hidden="true"
      width={ring.size}
      height={ring.size}
      viewBox={`0 0 ${ring.size} ${ring.size}`}
      className={cn("block shrink-0 rtl:-scale-x-100", toneClass)}
    >
      <g transform={`rotate(-90 ${ring.center} ${ring.center})`}>
        <circle cx={ring.center} cy={ring.center} r={ring.radius} strokeWidth={ring.stroke} className="fill-none stroke-muted" />
        <circle
          data-slot="cell-progress-arc"
          cx={ring.center}
          cy={ring.center}
          r={ring.radius}
          strokeWidth={ring.stroke}
          strokeDasharray={`${fraction * ring.circumference} ${ring.circumference}`}
          className="fill-none stroke-current"
        />
        {tick === null ? null : (
          <line data-slot="cell-progress-target" {...tick} strokeWidth={1.5} className="stroke-foreground" />
        )}
      </g>
    </svg>
  );
}

/** The gauge: a muted half ring, a toned arc from the left end, and the target as a tick across the stroke. */
function ProgressGaugeMark({ fraction, targetFraction, heightPx, toneClass }: ProgressMarkProps): React.JSX.Element {
  const gauge = gaugeGeometry(heightPx);
  const arc = gaugeArcPath(gauge);
  const tick = targetFraction === null ? null : gaugeTick(gauge, targetFraction);
  return (
    <svg
      aria-hidden="true"
      width={gauge.width}
      height={gauge.height}
      viewBox={`0 0 ${String(gauge.width)} ${String(gauge.height)}`}
      className={cn("block shrink-0 rtl:-scale-x-100", toneClass)}
    >
      <path data-slot="cell-progress-gauge-track" d={arc} strokeWidth={gauge.stroke} className="fill-none stroke-muted" />
      <path
        data-slot="cell-progress-arc"
        d={arc}
        strokeWidth={gauge.stroke}
        strokeDasharray={`${String(fraction * gauge.length)} ${String(gauge.length)}`}
        className="fill-none stroke-current"
      />
      {tick === null ? null : <line data-slot="cell-progress-target" {...tick} strokeWidth={1.5} className="stroke-foreground" />}
    </svg>
  );
}

/** A round variant's mark: the ring or the gauge (the bar is drawn inside its track). */
function ProgressRoundMark({ variant, ...mark }: ProgressMarkProps & { readonly variant: "ring" | "gauge" }): React.JSX.Element {
  return variant === "ring" ? <ProgressRingMark {...mark} /> : <ProgressGaugeMark {...mark} />;
}

/**
 * A progress cell: the value's share of `min`…`max` as a bar, a ring or a gauge, with an optional target tick and the formatted
 * value beside it. A missing value shows the empty placeholder; text, a non-finite number or a range whose maximum is
 * not above its minimum shows the invalid one.
 */
export function ProgressCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, ProgressCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const spec = React.useMemo(() => NumberFormatSpecSchema.parse(config.format ?? {}), [config.format]);
  const read = readCellNumber(value);
  const range = readProgressRange(config.min ?? 0, config.max ?? 100);
  if (read.kind !== "number") {
    return <CellPlaceholder reason={read.kind} className={className} />;
  }
  if (range === null) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }

  const locale = format.region.locale;
  /** `amount` written in the column's number format. */
  const write = (amount: number): string => formatResultText(formatNumberValue(amount, spec, locale), String(amount));
  const valueText = formatResultText(formatNumberValue(value, spec, locale), String(read.value));
  const target = readFiniteNumber(perRowOption(row, config.target, config.targetFor));
  const name =
    target === null
      ? labels.bar(valueText, write(range.max))
      : labels.progressWithTarget(valueText, write(range.max), write(target));
  const tone = perRowOption(row, config.tone, config.toneFor) ?? DEFAULT_PROGRESS_TONE;
  const variant = config.variant ?? "bar";
  const heightPx = CELL_CHART_HEIGHT_PX[format.density];
  const widthPx = CELL_CHART_WIDTH_PX[format.density];
  const mark: ProgressMarkProps = {
    fraction: progressFraction(read.value, range),
    targetFraction: target === null ? null : progressFraction(target, range),
    heightPx,
    toneClass: TONE_TEXT_CLASS[tone],
  };

  return (
    <span
      data-slot="cell-progress"
      data-variant={variant}
      className={cn("inline-flex items-center gap-2 tabular-nums", CELL_TEXT_CLASS[format.density], className)}
    >
      <span
        role="progressbar"
        aria-label={name}
        aria-valuetext={name}
        aria-valuemin={range.min}
        aria-valuemax={range.max}
        aria-valuenow={clampToRange(read.value, range)}
        className={
          variant === "bar"
            ? "relative inline-block shrink-0 overflow-hidden rounded-full bg-muted forced-colors:outline-1 forced-colors:-outline-offset-1 forced-colors:outline-[color:GrayText]"
            : "inline-flex"
        }
        style={variant === "bar" ? { width: widthPx, height: progressTrackThickness(heightPx) } : undefined}
      >
        {variant === "bar" ? <ProgressBarMark {...mark} /> : <ProgressRoundMark variant={variant} {...mark} />}
      </span>
      {config.showValue === false ? null : <span aria-hidden="true">{valueText}</span>}
    </span>
  );
}

/** `value` held inside `range`, for `aria-valuenow`, which must not leave `aria-valuemin`…`aria-valuemax`. */
function clampToRange(value: number, range: ProgressRange): number {
  return Math.min(range.max, Math.max(range.min, value));
}
