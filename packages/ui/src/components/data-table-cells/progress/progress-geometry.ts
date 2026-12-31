// ============================================
// data-table-cells/progress/progress-geometry.ts — a progress cell's range and the layout of its marks
// ============================================
// Pure functions, no React: what the cell's range is, how far along the value is, and where the ring and
// the target tick go. The value is clamped for drawing only; the cell still names the real value.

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
