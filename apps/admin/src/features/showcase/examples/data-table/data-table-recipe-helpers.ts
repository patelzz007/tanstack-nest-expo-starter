// Small pure helpers the DataTable recipes share. They belong to the recipes (the smart layer), not to the table: the
// table only draws what the recipes hand it. The colour scales and in-cell charts are the kit's cell renderers now
// (`@repo/ui/components/data-table-cells`); what stays here is the recipes' own arithmetic.

/** Where a value sits between `min` and `max`, from 0 to 1; the middle (0.5) when every value is the same. */
export function normalizeToScale(value: number, min: number, max: number): number {
  if (max === min) {
    return HALF;
  }
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

const HALF = 0.5;

/** The smallest and largest of some numbers, or `{ min: 0, max: 0 }` for none. */
export function extentOf(values: readonly number[]): { readonly min: number; readonly max: number } {
  return values.length === 0 ? { min: 0, max: 0 } : { min: Math.min(...values), max: Math.max(...values) };
}

/** How a number moved from one period to the next. */
export type Trend = "up" | "down" | "flat";

/** The direction from `previous` to `current`, treating a change smaller than `tolerance` as flat. */
export function trendOf(previous: number, current: number, tolerance = 0): Trend {
  if (Math.abs(current - previous) <= tolerance) {
    return "flat";
  }
  return current > previous ? "up" : "down";
}

/** A change as a percentage of where it started, or `null` when it started at zero. */
export function percentChange(previous: number, current: number): number | null {
  return previous === 0 ? null : ((current - previous) / Math.abs(previous)) * PERCENT;
}

const PERCENT = 100;
