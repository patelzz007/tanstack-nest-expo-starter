// ============================================
// data-table-cells/shared/cell-labels.ts — the renderers' copy
// ============================================
// Every word a cell renderer shows or announces. The catalogues in `lib/labels/messages` translate them; a renderer
// reads them with `useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS)`. Values arrive formatted, so a
// label only arranges them.

import type { TrendDirection } from "@repo/ui-kit-logic";

/** How strong a heatmap cell is, from lowest to highest. */
export type HeatLevel = "veryLow" | "low" | "medium" | "high" | "veryHigh";

/** A check cell's answer. */
export type CheckAnswer = "yes" | "no" | "notApplicable";

/** The medal of each of the top three ranks. */
export type RankMedal = "gold" | "silver" | "bronze";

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
  /** What joins the parts of an accessible name or the items of a list: ", " in English. */
  readonly listSeparator: string;
  /** A value with what it is: "Headhaul 120". */
  readonly labelledValue: (label: string, value: string) => string;
  /** A check cell's answer: "Yes", "No", "Not applicable". */
  readonly check: (answer: CheckAnswer) => string;
  /** A rank: "Rank 3". */
  readonly rank: (position: string) => string;
  /** A top-three rank's medal: "gold medal". */
  readonly rankMedal: (medal: RankMedal) => string;
  /** How far a rank moved since the last period: "up 2 places", "down 1 place", "no change". */
  readonly rankMovement: (direction: TrendDirection, places: number) => string;
  /** The items a cell has no room for: "3 more: Alpha, Beta, Gamma". */
  readonly moreItems: (count: number, items: string) => string;
  /** A strip of tiles: "12 items: Open 3, Due 2, None 7". */
  readonly strip: (count: number, summary: string) => string;
  /** Marks on a shared axis: "8 marks from 45 to 98, on a scale of 0 to 100". */
  readonly stripSwarm: (count: number, low: string, high: string, min: string, max: string) => string;
  /** A span on a shared axis: "From 3 Feb 2027 to 30 Jun 2027". */
  readonly stripSpan: (start: string, end: string) => string;
  /** A value against its target: "72% of target 80%". */
  readonly ofTarget: (value: string, target: string) => string;
  /** A stacked bar and its legend: "Total 100: Email 40, Chat 60". */
  readonly stacked: (total: string, legend: string) => string;
  /** A series' range and its latest value: "Range 12 to 18, latest 15". */
  readonly rangeBand: (low: string, high: string, last: string) => string;
  /** A dot matrix: "12 values from 3 to 18, latest 15". */
  readonly dotMatrix: (count: number, low: string, high: string, last: string) => string;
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

/** The English answer words. */
const CHECK_WORDS: Readonly<Record<CheckAnswer, string>> = { yes: "Yes", no: "No", notApplicable: "Not applicable" };

/** `count` and an English noun, in the singular for one. */
function counted(count: number, one: string, other: string): string {
  return `${count.toLocaleString("en-MY")} ${count === 1 ? one : other}`;
}

/** An English rank movement. */
function rankMovementWords(direction: TrendDirection, places: number): string {
  return direction === "flat" ? "no change" : `${direction} ${counted(places, "place", "places")}`;
}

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
  listSeparator: ", ",
  labelledValue: (label, value) => `${label} ${value}`,
  check: (answer) => CHECK_WORDS[answer],
  rank: (position) => `Rank ${position}`,
  rankMedal: (medal) => `${medal} medal`,
  rankMovement: rankMovementWords,
  moreItems: (count, items) => `${count.toLocaleString("en-MY")} more: ${items}`,
  strip: (count, summary) => `${counted(count, "item", "items")}: ${summary}`,
  stripSwarm: (count, low, high, min, max) =>
    `${counted(count, "mark", "marks")} from ${low} to ${high}, on a scale of ${min} to ${max}`,
  stripSpan: (start, end) => `From ${start} to ${end}`,
  ofTarget: (value, target) => `${value} of target ${target}`,
  stacked: (total, legend) => `Total ${total}: ${legend}`,
  rangeBand: (low, high, last) => `Range ${low} to ${high}, latest ${last}`,
  dotMatrix: (count, low, high, last) => `${counted(count, "value", "values")} from ${low} to ${high}, latest ${last}`,
};
