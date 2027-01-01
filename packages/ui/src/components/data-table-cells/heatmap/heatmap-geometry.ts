// ============================================
// data-table-cells/heatmap/heatmap-geometry.ts — which of five heat levels a value reaches, and its tint
// ============================================
// Pure functions, no React. Four cut points split the values into five levels, either evenly over `min`…`max` or as
// the consumer gives them. Each level is a fixed opacity step of a semantic tone token, written out in full so
// Tailwind sees every class; the two strongest levels switch to the background colour for the text, so it stays
// readable on the darker tint.

import type { CellTone } from "@repo/ui-kit-logic";
import { z } from "zod";

import type { HeatLevel } from "../shared/cell-labels";

/** The heat levels, lowest first. */
export const HEAT_LEVELS: readonly HeatLevel[] = ["veryLow", "low", "medium", "high", "veryHigh"];

/** Four ascending cut points: a value at or above the n-th is at least the (n+1)-th level. */
export type HeatCuts = readonly [number, number, number, number];

/** Four finite cut points, each above the one before. */
const HeatCutsSchema = z
  .tuple([z.number(), z.number(), z.number(), z.number()])
  .refine(([first, second, third, fourth]) => first < second && second < third && third < fourth);

/** How many bands an even split of `min`…`max` makes. */
const HEAT_BAND_COUNT = 5;

/**
 * The cut points: `thresholds` when given (four ascending finite numbers), else an even split of `min`…`max` into
 * five bands. `null` when they cannot be read, so the cell shows the invalid placeholder instead of guessing.
 */
export function readHeatCuts(min: number, max: number, thresholds: readonly number[] | undefined): HeatCuts | null {
  if (thresholds !== undefined) {
    const parsed = HeatCutsSchema.safeParse(thresholds);
    return parsed.success ? parsed.data : null;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return null;
  }
  const step = (max - min) / HEAT_BAND_COUNT;
  return [min + step, min + 2 * step, min + 3 * step, min + 4 * step];
}

/** The level `value` reaches: below the first cut is `veryLow`, at or above the last is `veryHigh`. */
export function heatLevelOf(value: number, [first, second, third, fourth]: HeatCuts): HeatLevel {
  if (value < first) {
    return "veryLow";
  }
  if (value < second) {
    return "low";
  }
  if (value < third) {
    return "medium";
  }
  return value < fourth ? "high" : "veryHigh";
}

/**
 * Each tone's tint at each level: opacity steps of its token, with background-coloured text on the two strongest. The
 * steps keep the text at 4.5:1 or more in the light and dark themes: up to 35% the page's own text reads on the tint,
 * and from 85% (95% for the muted tone, which is paler) the background colour does. Between them neither does, so no
 * level sits there.
 */
const HEAT_CLASS: Readonly<Record<CellTone, Readonly<Record<HeatLevel, string>>>> = {
  success: {
    veryLow: "bg-success-foreground/10 text-foreground",
    low: "bg-success-foreground/20 text-foreground",
    medium: "bg-success-foreground/35 text-foreground",
    high: "bg-success-foreground/85 text-background",
    veryHigh: "bg-success-foreground text-background",
  },
  warning: {
    veryLow: "bg-warning-foreground/10 text-foreground",
    low: "bg-warning-foreground/20 text-foreground",
    medium: "bg-warning-foreground/35 text-foreground",
    high: "bg-warning-foreground/85 text-background",
    veryHigh: "bg-warning-foreground text-background",
  },
  danger: {
    veryLow: "bg-destructive-foreground/10 text-foreground",
    low: "bg-destructive-foreground/20 text-foreground",
    medium: "bg-destructive-foreground/35 text-foreground",
    high: "bg-destructive-foreground/85 text-background",
    veryHigh: "bg-destructive-foreground text-background",
  },
  info: {
    veryLow: "bg-info-foreground/10 text-foreground",
    low: "bg-info-foreground/20 text-foreground",
    medium: "bg-info-foreground/35 text-foreground",
    high: "bg-info-foreground/85 text-background",
    veryHigh: "bg-info-foreground text-background",
  },
  neutral: {
    veryLow: "bg-foreground/10 text-foreground",
    low: "bg-foreground/20 text-foreground",
    medium: "bg-foreground/35 text-foreground",
    high: "bg-foreground/85 text-background",
    veryHigh: "bg-foreground text-background",
  },
  muted: {
    veryLow: "bg-muted-foreground/10 text-foreground",
    low: "bg-muted-foreground/20 text-foreground",
    medium: "bg-muted-foreground/35 text-foreground",
    high: "bg-muted-foreground/95 text-background",
    veryHigh: "bg-muted-foreground text-background",
  },
};

/** The background and text classes of `tone` at `level`. */
export function heatLevelClass(tone: CellTone, level: HeatLevel): string {
  return HEAT_CLASS[tone][level];
}
