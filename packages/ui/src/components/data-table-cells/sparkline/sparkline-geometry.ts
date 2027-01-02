// ============================================
// data-table-cells/sparkline/sparkline-geometry.ts — a series laid out as an in-cell line, area, bars or dots
// ============================================
// Pure functions, no React. A series is bounded (`MAX_SPARKLINE_POINTS`) before it is drawn, so a row with a long
// history never builds a huge path; a flat series is drawn across the middle instead of dividing by zero.

/** The most points a sparkline draws: the latest ones. More would not be visible in a cell anyway. */
export const MAX_SPARKLINE_POINTS = 200;

/** The drawing box, in pixels. */
export interface SparklineBox {
  readonly width: number;
  readonly height: number;
}

/** A point in the box. */
export interface SparklinePoint {
  readonly x: number;
  readonly y: number;
}

/** One bar of the `bars` variant, in the box. */
export interface SparklineBar {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Room left at the box's edges so the stroke and the end dot are not cut off. */
const EDGE_PADDING_PX = 2;
/** The share of a bar's slot that the bar fills; the rest is the gap. */
const BAR_FILL_RATIO = 0.7;
/** The thinnest bar, and the height of a zero bar, so every point stays visible. */
const MIN_BAR_PX = 1;

/** The finite points of `points`, the latest `MAX_SPARKLINE_POINTS` of them, in order. */
export function sparklineSeries(points: readonly number[]): readonly number[] {
  return points.filter((point) => Number.isFinite(point)).slice(-MAX_SPARKLINE_POINTS);
}

/** `value` rounded to two decimals, to keep path text short. */
function rounded(value: number): number {
  return Math.round(value * 100) / 100;
}

/** The vertical position of `value` in `low`…`high`, top is high; a flat domain sits in the middle. */
function yOf(value: number, low: number, high: number, box: SparklineBox): number {
  if (high === low) {
    return box.height / 2;
  }
  return EDGE_PADDING_PX + ((high - value) / (high - low)) * (box.height - 2 * EDGE_PADDING_PX);
}

/** The horizontal position of point `index` of `count`; a single point is centred. */
function xOf(index: number, count: number, box: SparklineBox): number {
  if (count === 1) {
    return box.width / 2;
  }
  return EDGE_PADDING_PX + (index * (box.width - 2 * EDGE_PADDING_PX)) / (count - 1);
}

/** Every point of `series` in the box, scaled to the series' own lowest and highest value (the `dots` variant). */
export function sparklinePoints(series: readonly number[], box: SparklineBox): readonly SparklinePoint[] {
  const low = Math.min(...series);
  const high = Math.max(...series);
  return series.map((value, index): SparklinePoint => ({
    x: rounded(xOf(index, series.length, box)),
    y: rounded(yOf(value, low, high, box)),
  }));
}

/** The SVG path of the series as a line; empty for no points. */
export function sparklineLinePath(series: readonly number[], box: SparklineBox): string {
  return sparklinePoints(series, box)
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x} ${point.y}`)
    .join(" ");
}

/** The SVG path of the area under the line, closed along the bottom of the box; empty for no points. */
export function sparklineAreaPath(series: readonly number[], box: SparklineBox): string {
  const points = sparklinePoints(series, box);
  const first = points.at(0);
  const last = points.at(-1);
  if (first === undefined || last === undefined) {
    return "";
  }
  return `${sparklineLinePath(series, box)} L${last.x} ${box.height} L${first.x} ${box.height} Z`;
}

/** Where the line ends, for the end dot: `last` is the series' last point, so a series with no points has no end to ask for. */
export function sparklineEnd(series: readonly number[], last: number, box: SparklineBox): SparklinePoint {
  return {
    x: rounded(xOf(series.length - 1, series.length, box)),
    y: rounded(yOf(last, Math.min(...series), Math.max(...series), box)),
  };
}

/** The series as bars from a zero line (negative values hang below it), each at least a pixel wide and high. */
export function sparklineBars(series: readonly number[], box: SparklineBox): readonly SparklineBar[] {
  const low = Math.min(0, ...series);
  const high = Math.max(0, ...series);
  const zero = yOf(0, low, high, box);
  const slot = box.width / Math.max(1, series.length);
  const width = Math.max(MIN_BAR_PX, rounded(slot * BAR_FILL_RATIO));
  return series.map((value, index): SparklineBar => {
    const top = yOf(value, low, high, box);
    return {
      x: rounded(index * slot + (slot - width) / 2),
      y: rounded(Math.min(top, zero)),
      width,
      height: Math.max(MIN_BAR_PX, rounded(Math.abs(top - zero))),
    };
  });
}

/** The axis a range band is drawn on: the column's when it gives one, so rows compare, else the series' own. */
export interface SparklineAxis {
  readonly min?: number | undefined;
  readonly max?: number | undefined;
}

/** A range band in the box: the series' lowest and highest value as a band, and where the latest value sits. */
export interface SparklineRangeBand {
  readonly low: number;
  readonly high: number;
  readonly x: number;
  readonly width: number;
  readonly latestX: number;
}

/** The narrowest band, so a series that hardly moves still shows one. */
const MIN_BAND_PX = 2;

/**
 * The `range-band` variant's layout: the band from the series' lowest to highest value and the latest value's place,
 * on `axis` (each end defaults to the series' own). Values off the axis are clamped for drawing; a flat axis puts
 * everything in the middle. `null` when the axis cannot be read (an end that is not finite, or `max` below `min`).
 */
export function sparklineRangeBand(
  series: readonly number[],
  last: number,
  axis: SparklineAxis,
  box: SparklineBox,
): SparklineRangeBand | null {
  const low = Math.min(...series);
  const high = Math.max(...series);
  const from = axis.min ?? low;
  const to = axis.max ?? high;
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) {
    return null;
  }
  const span = box.width - 2 * EDGE_PADDING_PX;
  /** Where `value` sits on the axis, in pixels from the box's start. */
  const xAt = (value: number): number =>
    EDGE_PADDING_PX + (to === from ? 0.5 : Math.min(1, Math.max(0, (value - from) / (to - from)))) * span;
  const start = xAt(low);
  return {
    low,
    high,
    x: rounded(start),
    width: rounded(Math.max(MIN_BAND_PX, xAt(high) - start)),
    latestX: rounded(xAt(last)),
  };
}
