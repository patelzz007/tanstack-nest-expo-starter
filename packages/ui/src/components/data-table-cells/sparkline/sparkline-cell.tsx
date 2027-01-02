"use client";

// ============================================
// data-table-cells/sparkline/sparkline-cell.tsx — a row's series as a small in-cell chart
// ============================================
// Spec §5.9 (sparkline renderer). The series comes from the row through `points`, so the renderer stays generic; the
// cell's own value is not used. The chart is one `img` named with the direction and both ends ("Trend: rising, from
// 12 to 18"), so the shape is never the only signal; the `range-band` and `dot-matrix` variants (ours) are in their own
// files, each with its own typed config: the config is a union discriminated by `variant`. At most
// `MAX_SPARKLINE_POINTS` (the latest) are drawn; points that are not finite are skipped. Time runs with the reading
// direction, so the chart is mirrored in a right-to-left table.

import type { CellTone, NumberFormatInput } from "@repo/ui-kit-logic";
import { formatNumberValue, formatResultText, historyDirectionOf, NumberFormatSpecSchema } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CELL_CHART_HEIGHT_PX, CELL_CHART_WIDTH_PX } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";
import { SparklineDotMatrixChart } from "./sparkline-dot-matrix";
import { SparklineFrame } from "./sparkline-frame";
import {
  sparklineAreaPath,
  sparklineBars,
  sparklineEnd,
  sparklineLinePath,
  sparklinePoints,
  sparklineSeries,
  type SparklineBox,
} from "./sparkline-geometry";

export { MAX_DOT_MATRIX_ROWS } from "./sparkline-dot-matrix-geometry";
import { SparklineRangeBandChart } from "./sparkline-range-band";

/** The shapes that draw every point: `line`, `area`, `bars` and `dots`. */
export type SparklineSeriesVariant = "line" | "area" | "bars" | "dots";

/**
 * `line` a stroke with an end dot (the default); `area` the same with a soft fill under it; `bars` a bar per point;
 * `dots` a dot per point, the latest larger; `range-band` the band the series moved in, with the latest value marked; `dot-matrix` a dot per point, graded by value.
 */
export type SparklineCellVariant = SparklineSeriesVariant | "range-band" | "dot-matrix";

/** What every sparkline takes. */
export interface SparklineBaseConfig<TRow> {
  /** The row's series, oldest first. Only the latest `MAX_SPARKLINE_POINTS` (200) finite points are drawn. */
  readonly points: (row: TRow) => readonly number[];
  /** The chart's semantic tone, for every row. Default `info`. */
  readonly tone?: CellTone | undefined;
  /** A per-row tone (e.g. `danger` for a falling trend); wins over `tone` when given, and `null` falls back to `info`. */
  readonly toneFor?: ((row: TRow) => CellTone | null | undefined) | undefined;
  /** How the first and last values are written in the chart's name. Default: grouped, up to two decimals. */
  readonly format?: NumberFormatInput | undefined;
}

/** A sparkline that draws every point. */
export interface SparklineSeriesCellConfig<TRow> extends SparklineBaseConfig<TRow> {
  /** The chart's shape. Default `line`. */
  readonly variant?: SparklineSeriesVariant | undefined;
}

/** A range band. */
export interface SparklineRangeBandCellConfig<TRow> extends SparklineBaseConfig<TRow> {
  readonly variant: "range-band";
  /** The axis's start, for every row, so rows compare. Default each row's own lowest value. */
  readonly min?: number | undefined;
  /** The axis's end; must not be below `min`, else the invalid placeholder. Default each row's own highest value. */
  readonly max?: number | undefined;
}

/** A dot matrix. Its dots are graded into the heatmap's five levels. */
export interface SparklineDotMatrixCellConfig<TRow> extends SparklineBaseConfig<TRow> {
  readonly variant: "dot-matrix";
  /** How many rows the dots fill, column by column: a whole number from 1 to 4. Default 1. */
  readonly rows?: number | undefined;
  /** The bottom of the even split into levels, for every row, so rows compare. Default each row's own lowest value. */
  readonly min?: number | undefined;
  /** The top of the even split; must be above `min`. Default each row's own highest value. */
  readonly max?: number | undefined;
  /** Four ascending cut points instead of the even split, as the heatmap takes them. */
  readonly thresholds?: readonly number[] | undefined;
}

/** The configuration of {@link SparklineCell}: one of its variants. */
export type SparklineCellConfig<TRow> =
  | SparklineSeriesCellConfig<TRow>
  | SparklineRangeBandCellConfig<TRow>
  | SparklineDotMatrixCellConfig<TRow>;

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
  readonly variant: SparklineSeriesVariant;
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
 * A sparkline cell: the row's series as a small line, area, bar or dot chart named with its direction and first and
 * last values, or as the range it moved in or a matrix of graded dots, sized to the density. An empty series shows a dash named "No trend data".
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
  const first = series.at(0);
  const last = series.at(-1);

  if (first === undefined || last === undefined) {
    return (
      <span
        data-slot="cell-sparkline"
        data-variant={config.variant ?? "line"}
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
  const tone = (config.toneFor === undefined ? config.tone : config.toneFor(row)) ?? DEFAULT_SPARKLINE_TONE;
  const box: SparklineBox = { width: CELL_CHART_WIDTH_PX[format.density], height: CELL_CHART_HEIGHT_PX[format.density] };

  switch (config.variant) {
    case "range-band":
      return (
        <SparklineRangeBandChart
          series={series}
          last={last}
          axis={config}
          box={box}
          tone={tone}
          write={write}
          className={className}
        />
      );
    case "dot-matrix":
      return (
        <SparklineDotMatrixChart
          series={series}
          last={last}
          rows={config.rows}
          scale={config}
          box={box}
          tone={tone}
          write={write}
          className={className}
        />
      );
    case undefined:
    case "line":
    case "area":
    case "bars":
    case "dots": {
      const variant = config.variant ?? "line";
      const name = labels.sparkline(historyDirectionOf(series) ?? "flat", write(first), write(last));
      return (
        <SparklineFrame variant={variant} name={name} box={box} tone={tone} className={className}>
          <SparklineMarks series={series} box={box} last={last} variant={variant} />
        </SparklineFrame>
      );
    }
  }
}
