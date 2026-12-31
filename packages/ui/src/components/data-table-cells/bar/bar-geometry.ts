// ============================================
// data-table-cells/bar/bar-geometry.ts — where an in-cell comparison bar starts and how long it is
// ============================================
// Pure functions, no React. Positions are fractions of the track from its inline start, so the cell can place them
// with logical CSS and a right-to-left table mirrors them for free. Values are clamped for drawing only.

import { z } from "zod";

/** Where a bar grows from: `value` from the minimum; `diverging` from a zero line, negative values the other way. */
export type BarBaseline = "value" | "diverging";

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

/** The domain of `min`…`max` for `baseline`, or `null` when it cannot be drawn (an end not finite, or `max <= min`). */
export function readBarDomain(min: number, max: number, baseline: BarBaseline): BarDomain | null {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return null;
  }
  return { min, max, baseline: baseline === "value" ? min : clamped(0, min, max) };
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

/** One qualitative band of a bullet bar: it runs from the band before it up to `upTo`, and has a name. */
export interface BulletBand {
  readonly upTo: number;
  readonly label: string;
}

/** The most bands a bullet bar draws; more could not be told apart in a cell. */
export const MAX_BULLET_BANDS = 5;

/** Whether each band ends above the one before it. */
function ascending(bands: readonly BulletBand[]): boolean {
  let previous = Number.NEGATIVE_INFINITY;
  for (const band of bands) {
    if (band.upTo <= previous) {
      return false;
    }
    previous = band.upTo;
  }
  return true;
}

/** One to five bands, each named, their ends finite and each above the one before. */
const BulletBandsSchema = z
  .array(z.object({ upTo: z.number(), label: z.string().min(1) }))
  .min(1)
  .max(MAX_BULLET_BANDS)
  .refine(ascending);

/** `bands` when they can be drawn, `[]` when there are none, `null` when they cannot be read. */
export function readBulletBands(bands: readonly BulletBand[] | undefined): readonly BulletBand[] | null {
  if (bands === undefined) {
    return [];
  }
  const parsed = BulletBandsSchema.safeParse(bands);
  return parsed.success ? parsed.data : null;
}

/** The band `value` falls in: the first whose end is above it, else the last; `null` with no bands. */
export function bulletBandOf(value: number, bands: readonly BulletBand[]): BulletBand | null {
  return bands.find((band) => value < band.upTo) ?? bands.at(-1) ?? null;
}

/** Each band's start and length on the track, clamped to the domain. */
export function bulletBandSpans(bands: readonly BulletBand[], domain: BarDomain): readonly BarSpan[] {
  let from = 0;
  return bands.map((band): BarSpan => {
    const to = barFraction(band.upTo, domain);
    const span: BarSpan = { start: from, size: Math.max(0, to - from) };
    from = Math.max(from, to);
    return span;
  });
}

/** One part of a stacked bar, where it starts on the track and how much of it it takes. */
export interface StackedPart<TItem> {
  readonly item: TItem;
  readonly start: number;
  readonly size: number;
}

/**
 * The parts of a stacked bar end to end from the track's start, each `value / scale` of it; a stack past the scale
 * is cut at the track's end, and a scale of 0 or less draws nothing.
 */
export function stackedParts<TItem extends { readonly value: number }>(
  items: readonly TItem[],
  scale: number,
): readonly StackedPart<TItem>[] {
  let from = 0;
  return items.map((item): StackedPart<TItem> => {
    const to = scale > 0 ? Math.min(1, from + item.value / scale) : from;
    const part: StackedPart<TItem> = { item, start: from, size: to - from };
    from = to;
    return part;
  });
}
