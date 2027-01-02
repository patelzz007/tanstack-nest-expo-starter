// What a fill writes (spec §5.7 "Fill operations"): given the source cells along the fill's axis, the values of the
// cells it extends over. Copy repeats the source; a series continues numbers, dates (epoch days, so no time zone can
// shift them) and text with a trailing number ("Item 1", "Item 2"). Formulas are shifted by the formula engine through
// a port, since only it knows its references.

import { z } from "zod";

import { itemAt } from "../../list/item-at";
import type { GridCellValue } from "./record-model";

/** A fill continues a series (the fill handle), or copies the source (Ctrl/Cmd+D and +R). */
export type GridFillMode = "series" | "copy";

/** How a column's values fill: as the values look (`auto`), or as numbers, dates (epoch days) or text. */
export type GridFillKind = "auto" | "number" | "date" | "text";

/** The formula engine's half of a fill: a formula moved by an offset, its relative references shifted with it. */
export interface GridFormulaFiller {
  readonly shift: (formula: string, offset: { readonly rows: number; readonly columns: number }) => string;
}

/** What a fill line needs besides its source. */
export interface GridFillLineOptions {
  readonly kind: GridFillKind;
  readonly mode: GridFillMode;
  /** The axis the line runs along, and whether the fill runs towards higher indices (down, right) or lower. */
  readonly axis: "rows" | "columns";
  readonly forwards: boolean;
  readonly formulaFiller?: GridFormulaFiller | undefined;
}

/** The most significant digits a trailing number may have and still count up exactly. */
const MAX_PATTERN_DIGITS = 15;
/** The most decimals a series is rounded to. */
const MAX_DECIMALS = 15;
/** Two steps within this share of the step are the same step (floating point). */
const STEP_TOLERANCE = 1e-9;
const MONTHS_PER_YEAR = 12;
const MS_PER_DAY = 86_400_000;

const NumberSchema = z.number();
const TextSchema = z.string();

/** The value's number, or `null` when it is not one. */
function numberOf(value: GridCellValue): number | null {
  const parsed = NumberSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The value's text, or `null` when it is not text. */
function textOf(value: GridCellValue): string | null {
  const parsed = TextSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Every value as a number, or `null` when one is not. */
function allNumbers(values: readonly GridCellValue[]): number[] | null {
  const numbers: number[] = [];
  for (const value of values) {
    const number = numberOf(value);
    if (number === null) {
      return null;
    }
    numbers.push(number);
  }
  return numbers;
}

/** Whether a value is a formula: text that starts with "=". */
export function isGridFormula(value: GridCellValue): boolean {
  return textOf(value)?.startsWith("=") ?? false;
}

/** The source repeated over `count` cells. */
function cyclic(source: readonly GridCellValue[], count: number): GridCellValue[] {
  return Array.from({ length: count }, (_, offset) => itemAt(source, offset % source.length, null));
}

/** The one step between every pair of neighbours, or `null` when they differ. A single number has none. */
function constantStep(numbers: readonly number[]): number | null {
  const first = itemAt(numbers, 0, 0);
  const second = numbers.at(1);
  if (second === undefined) {
    return null;
  }
  const step = second - first;
  const tolerance = STEP_TOLERANCE * Math.max(1, Math.abs(step));
  const steady = numbers.every(
    (value, index) => index === 0 || Math.abs(value - itemAt(numbers, index - 1, 0) - step) <= tolerance,
  );
  return steady ? step : null;
}

/** How many decimals a number is written with (`MAX_DECIMALS` for exponent notation). */
function decimalsOf(value: number): number {
  const text = String(value);
  if (text.includes("e")) {
    return MAX_DECIMALS;
  }
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
}

/** `count` more terms after `last`, `step` apart, rounded to the source's decimals so 0.1 + 0.2 stays 0.3. */
function arithmetic(numbers: readonly number[], step: number, count: number): number[] {
  const last = itemAt(numbers, -1, 0);
  const decimals = Math.min(MAX_DECIMALS, Math.max(decimalsOf(step), ...numbers.map(decimalsOf)));
  return Array.from({ length: count }, (_, offset) => Number((last + step * (offset + 1)).toFixed(decimals)));
}

/** An epoch day's year, month (0-11) and day of the month, in UTC, which is how epoch days are counted. */
function calendarOf(epochDay: number): { readonly year: number; readonly month: number; readonly day: number } {
  const date = new Date(epochDay * MS_PER_DAY);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() };
}

/** The epoch day `months` after a calendar date, with the day clamped to the month's length (31 January + 1 = 28 February). */
function addMonths(year: number, month: number, day: number, months: number): number {
  const target = year * MONTHS_PER_YEAR + month + months;
  const targetYear = Math.floor(target / MONTHS_PER_YEAR);
  const targetMonth = target - targetYear * MONTHS_PER_YEAR;
  const length = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return Date.UTC(targetYear, targetMonth, Math.min(day, length)) / MS_PER_DAY;
}

/**
 * A date series: a day at a time from one date (back in time for a fill up or left); the same number of months apart
 * when every date falls on the same day of the month (1 January, 1 February: 1 March, as Excel does); otherwise the
 * same number of days apart.
 */
function dateSeries(days: readonly number[], count: number, forwards: boolean): number[] | null {
  if (days.length === 1) {
    return arithmetic(days, forwards ? 1 : -1, count);
  }
  const calendars = days.map(calendarOf);
  const first = itemAt(calendars, 0, calendarOf(0));
  const monthStep = constantStep(calendars.map((date) => date.year * MONTHS_PER_YEAR + date.month));
  if (monthStep !== null && monthStep !== 0 && calendars.every((date) => date.day === first.day)) {
    const last = itemAt(calendars, -1, first);
    return Array.from({ length: count }, (_, offset) => addMonths(last.year, last.month, first.day, monthStep * (offset + 1)));
  }
  const step = constantStep(days);
  return step === null ? null : arithmetic(days, step, count);
}

/** Text split around its last run of digits: "Item 007a" is "Item ", "007", "a". `null` without digits, or too many. */
function splitTrailingNumber(text: string): { readonly prefix: string; readonly digits: string; readonly suffix: string } | null {
  const isDigit = (position: number): boolean => text.charAt(position) >= "0" && text.charAt(position) <= "9";
  let end = text.length;
  while (end > 0 && !isDigit(end - 1)) {
    end -= 1;
  }
  let start = end;
  while (start > 0 && isDigit(start - 1)) {
    start -= 1;
  }
  const digits = text.slice(start, end);
  if (digits === "" || digits.length > MAX_PATTERN_DIGITS) {
    return null;
  }
  return { prefix: text.slice(0, start), digits, suffix: text.slice(end) };
}

/** A text series: the same text around a number that counts on ("Item 1", "Item 2"), keeping zero padding. */
function patternSeries(source: readonly GridCellValue[], count: number, forwards: boolean): string[] | null {
  const parts = source.map((value) => {
    const text = textOf(value);
    return text === null ? null : splitTrailingNumber(text);
  });
  const first = parts.at(0);
  if (first === null || first === undefined) {
    return null;
  }
  const numbers: number[] = [];
  let width = 0;
  for (const part of parts) {
    if (part === null || part.prefix !== first.prefix || part.suffix !== first.suffix) {
      return null;
    }
    numbers.push(Number(part.digits));
    width = part.digits.length > 1 && part.digits.startsWith("0") ? Math.max(width, part.digits.length) : width;
  }
  const single = forwards ? 1 : -1;
  const step = numbers.length === 1 ? single : constantStep(numbers);
  if (step === null) {
    return null;
  }
  return arithmetic(numbers, step, count).map(
    (number) => `${first.prefix}${String(Math.abs(number)).padStart(width, "0")}${first.suffix}`,
  );
}

/** The series of a source with no formula, as its kind and mode say; a copy when no series fits. */
function valueSeries(source: readonly GridCellValue[], count: number, options: GridFillLineOptions): GridCellValue[] {
  const { kind, mode, forwards } = options;
  if (mode === "copy") {
    return cyclic(source, count);
  }
  const numbers = allNumbers(source);
  if (numbers !== null && kind === "date") {
    return dateSeries(numbers, count, forwards) ?? cyclic(source, count);
  }
  if (numbers !== null) {
    const step = constantStep(numbers);
    return step === null ? cyclic(source, count) : arithmetic(numbers, step, count);
  }
  const pattern = kind === "auto" || kind === "text" ? patternSeries(source, count, forwards) : null;
  return pattern ?? cyclic(source, count);
}

/**
 * The values of `count` cells a fill extends over, nearest the source first. `source` runs along the fill's axis and
 * ends at the cell next to the first target: for a fill up or left the caller passes it reversed. A single number
 * copies (as in Excel; drag two to make a series), a single date counts on by days, and a source with a formula
 * repeats it, each copy shifted by its distance from the cell it copies.
 */
export function fillGridLine(source: readonly GridCellValue[], count: number, options: GridFillLineOptions): GridCellValue[] {
  if (source.length === 0 || count <= 0) {
    return Array.from({ length: Math.max(0, count) }, (): GridCellValue => null);
  }
  if (!source.some(isGridFormula)) {
    return valueSeries(source, count, options);
  }
  const length = source.length;
  return Array.from({ length: count }, (_, offset): GridCellValue => {
    const template = itemAt(source, offset % length, null);
    const formula = textOf(template);
    if (formula === null || options.formulaFiller === undefined || !formula.startsWith("=")) {
      return template;
    }
    const distance = (length + offset - (offset % length)) * (options.forwards ? 1 : -1);
    return options.formulaFiller.shift(formula, {
      rows: options.axis === "rows" ? distance : 0,
      columns: options.axis === "columns" ? distance : 0,
    });
  });
}
