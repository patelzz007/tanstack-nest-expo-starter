"use client";

// ============================================
// data-table-cells/sparkline/sparkline-cell.tsx — a row's series as an in-cell line, area, bars or dots
// ============================================
// Spec §5.9 (sparkline renderer). The series comes from the row through `points`, so the renderer stays generic; the
// cell's own value is not used. The chart is one `img` named with the direction and both ends ("Trend: rising, from
// 12 to 18"), so the shape is never the only signal. At most `MAX_SPARKLINE_POINTS` (the latest) are drawn; points
// that are not finite are skipped. Time runs with the reading direction, so the chart is mirrored in a right-to-left
// table.

import type { CellTone, NumberFormatInput } from "@repo/ui-kit-logic";
import { formatNumberValue, formatResultText, historyDirectionOf, NumberFormatSpecSchema } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CELL_CHART_HEIGHT_PX, CELL_CHART_WIDTH_PX, TONE_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";
import {
  sparklineAreaPath,
  sparklineBars,
  sparklineEnd,
  sparklineLinePath,
  sparklinePoints,
  sparklineSeries,
  type SparklineBox,
} from "./sparkline-geometry";

/**
 * `line` a stroke with an end dot (the default); `area` the same with a soft fill under it; `bars` a bar per point;
 * `dots` a dot per point, the latest larger.
 */
export type SparklineCellVariant = "line" | "area" | "bars" | "dots";

/** The configuration of {@link SparklineCell}. */
export interface SparklineCellConfig<TRow> {
  /** The row's series, oldest first. Only the latest `MAX_SPARKLINE_POINTS` (200) finite points are drawn. */
  readonly points: (row: TRow) => readonly number[];
  /** The chart's shape. Default `line`. */
  readonly variant?: SparklineCellVariant | undefined;
  /** The chart's semantic tone, for every row. Default `info`. */
  readonly tone?: CellTone | undefined;
  /** A per-row tone (e.g. `danger` for a falling trend); wins over `tone` when given, and `null` falls back to `info`. */
  readonly toneFor?: ((row: TRow) => CellTone | null | undefined) | undefined;
  /** How the first and last values are written in the chart's name. Default: grouped, up to two decimals. */
  readonly format?: NumberFormatInput | undefined;
}

/** The default tone of a sparkline. */
const DEFAULT_SPARKLINE_TONE: CellTone = "info";
/** The line's stroke width and the end dot's radius, in pixels. */
const LINE_STROKE_PX = 1.5;
const END_DOT_RADIUS_PX = 1.5;
/** A dot's radius in the `dots` variant, and the latest one's, in pixels. */
const DOT_RADIUS_PX = 1;
const LATEST_DOT_RADIUS_PX = 2;

/** The marks of one variant, drawn inside the chart's SVG. */
function SparklineMarks({
  series,
  box,
  last,
  variant,
}: {
  readonly series: readonly number[];
  readonly last: number;
  readonly box: SparklineBox;
  readonly variant: SparklineCellVariant;
}): React.JSX.Element {
  if (variant === "bars") {
    return (
      <>
        {sparklineBars(series, box).map((bar) => (
          <rect key={bar.x} data-slot="cell-sparkline-bar" {...bar} className="fill-current" />
        ))}
      </>
    );
  }
  if (variant === "dots") {
    const dots = sparklinePoints(series, box);
    return (
      <>
        {dots.map((dot, index) => (
          <circle
            key={dot.x}
            data-slot="cell-sparkline-dot"
            data-latest={index === dots.length - 1}
            cx={dot.x}
            cy={dot.y}
            r={index === dots.length - 1 ? LATEST_DOT_RADIUS_PX : DOT_RADIUS_PX}
            className="fill-current"
          />
        ))}
      </>
    );
  }
  const end = sparklineEnd(series, last, box);
  return (
    <>
      {variant === "area" ? (
        <path
          data-slot="cell-sparkline-area"
          d={sparklineAreaPath(series, box)}
          className="fill-current stroke-none opacity-20"
        />
      ) : null}
      <path
        data-slot="cell-sparkline-line"
        d={sparklineLinePath(series, box)}
        strokeWidth={LINE_STROKE_PX}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="fill-none stroke-current"
      />
      <circle data-slot="cell-sparkline-end" cx={end.x} cy={end.y} r={END_DOT_RADIUS_PX} className="fill-current" />
    </>
  );
}

/**
 * A sparkline cell: the row's series as a small line, area, bar or dot chart, sized to the density and named with its
 * direction and first and last values. An empty series shows a dash named "No trend data".
 */
export function SparklineCell<TRow>({
  row,
  config,
  density,
  className,
}: DataTableCellProps<TRow, SparklineCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const spec = React.useMemo(() => NumberFormatSpecSchema.parse(config.format ?? {}), [config.format]);
  const { points } = config;
  const series = React.useMemo(() => sparklineSeries(points(row)), [points, row]);
  const variant = config.variant ?? "line";
  const first = series.at(0);
  const last = series.at(-1);

  if (first === undefined || last === undefined) {
    return (
      <span
        data-slot="cell-sparkline"
        data-variant={variant}
        data-empty="true"
        className={cn("text-muted-foreground", className)}
      >
        <span aria-hidden="true">—</span>
        <span className="sr-only">{labels.sparklineEmpty}</span>
      </span>
    );
  }

  const locale = format.region.locale;
  /** `amount` written in the configured number format. */
  const write = (amount: number): string => formatResultText(formatNumberValue(amount, spec, locale), String(amount));
  const name = labels.sparkline(historyDirectionOf(series) ?? "flat", write(first), write(last));
  const tone = (config.toneFor === undefined ? config.tone : config.toneFor(row)) ?? DEFAULT_SPARKLINE_TONE;
  const box: SparklineBox = { width: CELL_CHART_WIDTH_PX[format.density], height: CELL_CHART_HEIGHT_PX[format.density] };

  return (
    <span data-slot="cell-sparkline" data-variant={variant} className={cn("inline-flex items-center", className)}>
      <svg
        role="img"
        aria-label={name}
        width={box.width}
        height={box.height}
        viewBox={`0 0 ${box.width} ${box.height}`}
        className={cn("block shrink-0 overflow-visible rtl:-scale-x-100", TONE_TEXT_CLASS[tone])}
      >
        <SparklineMarks series={series} box={box} last={last} variant={variant} />
      </svg>
    </span>
  );
}
