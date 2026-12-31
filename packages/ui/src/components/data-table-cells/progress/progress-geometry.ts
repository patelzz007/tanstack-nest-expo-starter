// ============================================
// data-table-cells/progress/progress-geometry.ts — reading a progress cell's numbers and laying out its marks
// ============================================
// Pure functions, no React: what the cell's value and range are, how far along the value is, and where the ring and
// the target tick go. The value is clamped for drawing only; the cell still names the real value.

import type { CellScalar } from "@repo/ui-kit-logic";
import { z } from "zod";

/** A cell value read as a number to draw, or why it cannot be drawn. */
export type CellNumber =
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "empty" }
  | { readonly kind: "invalid" };

/** A number or a bigint, as a number. Zod's number already refuses `NaN` and the infinities. */
const CellNumberSchema = z.union([z.number(), z.bigint().transform((value): number => Number(value))]);

const EMPTY_CELL_NUMBER: CellNumber = { kind: "empty" };
const INVALID_CELL_NUMBER: CellNumber = { kind: "invalid" };

/** Reads a cell's value: `null`/`undefined` are empty; a finite number or bigint is drawn; anything else is invalid. */
export function readCellNumber(value: CellScalar): CellNumber {
  if (value === null || value === undefined) {
    return EMPTY_CELL_NUMBER;
  }
  const parsed = CellNumberSchema.safeParse(value);
  // A bigint too large for a number becomes an infinity, which cannot be drawn.
  return parsed.success && Number.isFinite(parsed.data) ? { kind: "number", value: parsed.data } : INVALID_CELL_NUMBER;
}

/** `value` when it is a finite number, else `null`: for optional numbers in a configuration, such as a target. */
export function readFiniteNumber(value: number | null | undefined): number | null {
  return value !== null && value !== undefined && Number.isFinite(value) ? value : null;
}

/**
 * A configuration option that may be fixed or per row: the accessor wins when it is given, even when it answers
 * `null` (that row has none); otherwise the fixed value.
 */
export function perRowOption<TRow, TValue>(
  row: TRow,
  fixed: TValue | undefined,
  forRow: ((row: TRow) => TValue | null | undefined) | undefined,
): TValue | null | undefined {
  return forRow === undefined ? fixed : forRow(row);
}

/** A drawable range: both ends finite and `max` above `min`. */
export interface ProgressRange {
  readonly min: number;
  readonly max: number;
}

/** The range from `min` to `max`, or `null` when it cannot be drawn (an end is not finite, or `max <= min`). */
export function readProgressRange(min: number, max: number): ProgressRange | null {
  return Number.isFinite(min) && Number.isFinite(max) && max > min ? { min, max } : null;
}

/** How far `value` is along `range`, from 0 to 1, clamped so an out-of-range value draws an empty or full mark. */
export function progressFraction(value: number, range: ProgressRange): number {
  return Math.min(1, Math.max(0, (value - range.min) / (range.max - range.min)));
}

/** The smallest bar thickness that still reads as a bar. */
const MIN_TRACK_THICKNESS_PX = 4;

/** The bar's thickness for a chart height: a third of it, at least 4 px. */
export function progressTrackThickness(chartHeightPx: number): number {
  return Math.max(MIN_TRACK_THICKNESS_PX, Math.round(chartHeightPx / 3));
}

/** A ring's box and stroke, in pixels. */
export interface RingGeometry {
  readonly size: number;
  readonly center: number;
  readonly stroke: number;
  readonly radius: number;
  readonly circumference: number;
}

/** The thinnest ring stroke. */
const MIN_RING_STROKE_PX = 2;

/** A ring that fills a `size` square: its stroke is a sixth of the size (at least 2 px) and sits inside the box. */
export function ringGeometry(size: number): RingGeometry {
  const stroke = Math.max(MIN_RING_STROKE_PX, Math.round(size / 6));
  const radius = (size - stroke) / 2;
  return { size, center: size / 2, stroke, radius, circumference: 2 * Math.PI * radius };
}

/** A line segment, in the ring's box. */
export interface TickSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/**
 * The target tick across the ring's stroke at `fraction` of a turn, measured from the positive x axis. The cell turns
 * the whole ring by -90°, so 0 is at the top.
 */
export function ringTick(ring: RingGeometry, fraction: number): TickSegment {
  const angle = fraction * 2 * Math.PI;
  const inner = ring.radius - ring.stroke / 2;
  const outer = ring.radius + ring.stroke / 2;
  return {
    x1: ring.center + inner * Math.cos(angle),
    y1: ring.center + inner * Math.sin(angle),
    x2: ring.center + outer * Math.cos(angle),
    y2: ring.center + outer * Math.sin(angle),
  };
}
