// ============================================
// data-table-cells/bar/bar-geometry.ts — where an in-cell comparison bar starts and how long it is
// ============================================
// Pure functions, no React. Positions are fractions of the track from its inline start, so the cell can place them
// with logical CSS and a right-to-left table mirrors them for free. Values are clamped for drawing only.

/** `value` a bar from the minimum (the default); `diverging` a bar from a zero line, negative values the other way. */
export type BarCellVariant = "value" | "diverging";

/** A drawable range and the value bars grow from. */
export interface BarDomain {
  readonly min: number;
  readonly max: number;
  /** Where bars start: the minimum of a `value` bar, zero (held inside the range) of a `diverging` one. */
  readonly baseline: number;
}

/** A bar's start and length, as fractions of the track from its inline start. */
export interface BarSpan {
  readonly start: number;
  readonly size: number;
}

/** `value` held inside `min`…`max`. */
function clamped(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The domain of `min`…`max` for `variant`, or `null` when it cannot be drawn (an end not finite, or `max <= min`). */
export function readBarDomain(min: number, max: number, variant: BarCellVariant): BarDomain | null {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return null;
  }
  return { min, max, baseline: variant === "value" ? min : clamped(0, min, max) };
}

/** Where `value` sits along the track, from 0 to 1, clamped: for the bar's end, the target tick and the zero line. */
export function barFraction(value: number, domain: BarDomain): number {
  return (clamped(value, domain.min, domain.max) - domain.min) / (domain.max - domain.min);
}

/** The bar from the baseline to `value`, whichever side of it the value is. */
export function barSpan(value: number, domain: BarDomain): BarSpan {
  const end = barFraction(value, domain);
  const base = barFraction(domain.baseline, domain);
  return { start: Math.min(end, base), size: Math.abs(end - base) };
}

/** The share of the chart height a bar fills. */
const BAR_THICKNESS_RATIO = 0.6;

/** The bar's thickness for a chart height, in pixels. */
export function barThickness(chartHeightPx: number): number {
  return Math.round(chartHeightPx * BAR_THICKNESS_RATIO);
}
