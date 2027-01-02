/**
 * KPI values a grid shows (spec §5.9). The consumer computes the business values (current, previous period, target,
 * forecast, history); the grid only derives what it needs to display them: the change, the achievement against target,
 * the variance, the direction of the trend and whether that is good news. Every ratio is safe: a zero or missing base
 * is a named result, never `Infinity` or `NaN`.
 */
import { z } from "zod";

/** The most history points a KPI carries into a cell (a sparkline needs far fewer). */
export const MAX_KPI_HISTORY = 1000;

/** Percent units per whole. */
const PERCENT_UNITS = 100;

/** Which way is good for this KPI: more sales is good (`higher`), more refunds is not (`lower`), or neither. */
export const KpiPolaritySchema = z.enum(["higher", "lower", "neutral"]);

/** One polarity. */
export type KpiPolarity = z.output<typeof KpiPolaritySchema>;

/** One KPI as the consumer computed it. Every number is finite. */
export const KpiValueSchema = z.object({
  current: z.number(),
  previous: z.number().nullable().default(null),
  target: z.number().nullable().default(null),
  forecast: z.number().nullable().default(null),
  history: z.array(z.number()).max(MAX_KPI_HISTORY).default([]),
  polarity: KpiPolaritySchema.default("higher"),
  /** A change no larger than this (in the value's own units) reads as flat. */
  flatTolerance: z.number().min(0).default(0),
});

/** A parsed KPI. */
export type KpiValue = z.output<typeof KpiValueSchema>;

/** What a KPI may be written as, before defaults are filled. */
export type KpiValueInput = z.input<typeof KpiValueSchema>;

/** A percentage that may have no meaning: no base to compare with, or a base of zero. */
export type SafePercentage =
  | { readonly kind: "value"; readonly percent: number }
  | { readonly kind: "undefined"; readonly reason: "no-base" | "zero-base" | "out-of-range" };

/** The direction a value moved. */
export type TrendDirection = "up" | "down" | "flat";

/** Whether a move is good news, given the KPI's polarity. */
export type KpiSentiment = "positive" | "negative" | "neutral";

/** What a renderer shows for one KPI. */
export interface KpiDisplay {
  readonly current: number;
  /** `current - previous`, or `null` with no previous value. */
  readonly absoluteChange: number | null;
  /** The change as a percentage of the previous value's magnitude. */
  readonly percentChange: SafePercentage;
  /** The direction of the change (flat with no previous value). */
  readonly direction: TrendDirection;
  readonly sentiment: KpiSentiment;
  readonly target: number | null;
  /** `current / target`, in percent units. */
  readonly achievement: SafePercentage;
  /** `current - target`, or `null` with no target. */
  readonly variance: number | null;
  /** The variance as a percentage of the target's magnitude. */
  readonly variancePercent: SafePercentage;
  readonly forecast: number | null;
  /** `forecast - target`, or `null` without both. */
  readonly forecastVariance: number | null;
  /** The direction from the first to the last history point, or `null` with fewer than two points. */
  readonly historyDirection: TrendDirection | null;
  readonly history: readonly number[];
}

/**
 * `part / base × 100`, or why that has no meaning: no base, a zero base, or a base so small the ratio overflows. The
 * base's magnitude is used, so a change from −10 to −5 is +50 %.
 */
export function safePercentage(part: number, base: number | null): SafePercentage {
  if (base === null) {
    return { kind: "undefined", reason: "no-base" };
  }
  if (base === 0) {
    return { kind: "undefined", reason: "zero-base" };
  }
  const percent = (part / Math.abs(base)) * PERCENT_UNITS;
  return Number.isFinite(percent) ? { kind: "value", percent } : { kind: "undefined", reason: "out-of-range" };
}

/** The direction of a change: flat when its magnitude is within `tolerance`. */
export function trendDirectionOf(change: number, tolerance = 0): TrendDirection {
  if (Math.abs(change) <= tolerance) {
    return "flat";
  }
  return change > 0 ? "up" : "down";
}

/** Whether `direction` is good news for a KPI of `polarity`. */
export function sentimentOf(direction: TrendDirection, polarity: KpiPolarity): KpiSentiment {
  if (direction === "flat" || polarity === "neutral") {
    return "neutral";
  }
  return (direction === "up") === (polarity === "higher") ? "positive" : "negative";
}

/** The direction from the first history point to the last, or `null` with fewer than two. */
export function historyDirectionOf(history: readonly number[], tolerance = 0): TrendDirection | null {
  const first = history.at(0);
  const last = history.at(-1);
  if (first === undefined || last === undefined || history.length < 2) {
    return null;
  }
  return trendDirectionOf(last - first, tolerance);
}

/** Everything a renderer shows for `kpi`, derived without any business rule of its own. */
export function deriveKpiDisplay(kpi: KpiValue): KpiDisplay {
  const absoluteChange = kpi.previous === null ? null : kpi.current - kpi.previous;
  const direction = absoluteChange === null ? "flat" : trendDirectionOf(absoluteChange, kpi.flatTolerance);
  const variance = kpi.target === null ? null : kpi.current - kpi.target;
  return {
    current: kpi.current,
    absoluteChange,
    percentChange: safePercentage(absoluteChange ?? 0, kpi.previous),
    direction,
    sentiment: sentimentOf(direction, kpi.polarity),
    target: kpi.target,
    achievement: safePercentage(kpi.current, kpi.target),
    variance,
    variancePercent: safePercentage(variance ?? 0, kpi.target),
    forecast: kpi.forecast,
    forecastVariance: kpi.forecast === null || kpi.target === null ? null : kpi.forecast - kpi.target,
    historyDirection: historyDirectionOf(kpi.history, kpi.flatTolerance),
    history: kpi.history,
  };
}
