// ============================================
// data-table-cells/sparkline/sparkline-dot-matrix-geometry.ts — a series laid out as a matrix of graded dots
// ============================================
// Pure functions, no React. The dots fill one to four rows column by column, oldest first, as small as needed to fit
// the chart's width (never under `MIN_DOT_PITCH_PX`; the oldest points that still do not fit are left out). Each dot
// takes one of the heatmap's five levels, from four cut points or an even split of the axis.

import { z } from "zod";

import { heatLevelOf, readHeatCuts, type HeatCuts } from "../heatmap/heatmap-geometry";
import type { HeatLevel } from "../shared/cell-labels";
import type { SparklineBox } from "./sparkline-geometry";

/** The most rows a dot matrix has: more would be too small to see in a cell. */
export const MAX_DOT_MATRIX_ROWS = 4;

/** The smallest space a dot takes, in pixels, its gap included. */
const MIN_DOT_PITCH_PX = 3;

/** A whole number of rows from one to `MAX_DOT_MATRIX_ROWS`. */
const RowsSchema = z.int().min(1).max(MAX_DOT_MATRIX_ROWS);

/** Where the dots go. */
export interface DotMatrixLayout {
  /** The points drawn: the latest that fit. */
  readonly shown: readonly number[];
  readonly rows: number;
  readonly columns: number;
  /** The space each dot takes, in pixels, its gap included. */
  readonly pitch: number;
}

/**
 * The layout of `series` in `rows` rows (default one) inside `box`: `null` when `rows` is not a whole number from one to
 * four. A series shorter than `rows` takes one row per point.
 */
export function dotMatrixLayout(series: readonly number[], rows: number | undefined, box: SparklineBox): DotMatrixLayout | null {
  const parsed = RowsSchema.safeParse(rows ?? 1);
  if (!parsed.success) {
    return null;
  }
  const capacity = parsed.data * Math.max(1, Math.floor(box.width / MIN_DOT_PITCH_PX));
  const shown = series.slice(-capacity);
  const used = Math.max(1, Math.min(parsed.data, shown.length));
  const columns = Math.max(1, Math.ceil(shown.length / used));
  const pitch = Math.max(MIN_DOT_PITCH_PX, Math.min(Math.floor(box.height / used), Math.floor(box.width / columns)));
  return { shown, rows: used, columns, pitch };
}

/** The matrix's grading: four cut points, every dot at the middle level, or none it can read. */
export type DotMatrixGrading = { readonly kind: "cuts"; readonly cuts: HeatCuts } | { readonly kind: "flat" };

/** What grades the dots: four cut points, or an even split of `min`…`max` (each defaults to the series' own end). */
export interface DotMatrixScale {
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly thresholds?: readonly number[] | undefined;
}

/**
 * How the dots are graded: the `thresholds` when given, else an even split of the axis; a flat series with no axis given
 * puts every dot at the middle level. `null` when the cut points or the axis cannot be read.
 */
export function dotMatrixGrading(shown: readonly number[], scale: DotMatrixScale): DotMatrixGrading | null {
  const low = scale.min ?? Math.min(...shown);
  const high = scale.max ?? Math.max(...shown);
  if (scale.thresholds === undefined && scale.min === undefined && scale.max === undefined && low === high) {
    return { kind: "flat" };
  }
  const cuts = readHeatCuts(low, high, scale.thresholds);
  return cuts === null ? null : { kind: "cuts", cuts };
}

/** The level of `value` under `grading`. */
export function dotMatrixLevelOf(value: number, grading: DotMatrixGrading): HeatLevel {
  return grading.kind === "flat" ? "medium" : heatLevelOf(value, grading.cuts);
}
