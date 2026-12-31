// ============================================
// data-table-cells/shared/cell-labels.ts — the renderers' copy
// ============================================
// Every word a cell renderer shows or announces. The catalogues in `lib/labels/messages` translate them; a renderer
// reads them with `useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS)`. Values arrive formatted, so a
// label only arranges them.

import type { TrendDirection } from "@repo/ui-kit-logic";

/** How strong a heatmap cell is, from lowest to highest. */
export type HeatLevel = "veryLow" | "low" | "medium" | "high" | "veryHigh";

/** The renderers' copy. */
export interface DataTableCellLabels {
  /** Screen-reader text of an empty cell, whose visible mark is a dash. */
  readonly empty: string;
  /** Accessible name of the menu that holds a cell's further actions. */
  readonly moreActions: string;
  /** Screen-reader text of a value the cell could not read. */
  readonly invalid: string;
  /** Accessible name of the copy button, e.g. "Copy INV-001". */
  readonly copy: (value: string) => string;
  /** Announced after a copy. */
  readonly copied: string;
  /** Screen-reader text after a link that opens a new tab. */
  readonly opensInNewTab: string;
  /** A trend's accessible name: "Rising, +12.5%". */
  readonly trend: (direction: TrendDirection, change: string) => string;
  /** A sparkline's accessible name: "Trend: rising, from 12 to 18". */
  readonly sparkline: (direction: TrendDirection, first: string, last: string) => string;
  /** A sparkline with no points. */
  readonly sparklineEmpty: string;
  /** A bar's accessible name: "950 of 1,000". */
  readonly bar: (value: string, max: string) => string;
  /** A progress bar's accessible name with a target: "75 of 100, target 90". */
  readonly progressWithTarget: (value: string, max: string, target: string) => string;
  /** A heatmap cell's accessible name: "82%, high". */
  readonly heatmap: (value: string, level: HeatLevel) => string;
}

/** The English direction words, capitalised and in a sentence. */
const DIRECTION_WORDS: Readonly<Record<TrendDirection, string>> = { up: "rising", down: "falling", flat: "steady" };

/** The English heat words. */
const HEAT_WORDS: Readonly<Record<HeatLevel, string>> = {
  veryLow: "very low",
  low: "low",
  medium: "medium",
  high: "high",
  veryHigh: "very high",
};

/** `word` with its first letter in upper case. */
function capitalised(word: string): string {
  return `${word.charAt(0).toLocaleUpperCase("en")}${word.slice(1)}`;
}

/** English, when no provider supplies the labels. */
export const DEFAULT_DATA_TABLE_CELL_LABELS: DataTableCellLabels = {
  empty: "No value",
  moreActions: "More actions",
  invalid: "Invalid value",
  copy: (value) => `Copy ${value}`,
  copied: "Copied",
  opensInNewTab: "(opens in a new tab)",
  trend: (direction, change) => `${capitalised(DIRECTION_WORDS[direction])}, ${change}`,
  sparkline: (direction, first, last) => `Trend: ${DIRECTION_WORDS[direction]}, from ${first} to ${last}`,
  sparklineEmpty: "No trend data",
  bar: (value, max) => `${value} of ${max}`,
  progressWithTarget: (value, max, target) => `${value} of ${max}, target ${target}`,
  heatmap: (value, level) => `${value}, ${HEAT_WORDS[level]}`,
};
