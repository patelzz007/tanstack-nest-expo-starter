// What a person types into a DataTable cell, read as the value the column stores (spec §5.7). Pure: the editor gives
// the text and the viewer's number separators (which the UI reads from `Intl`), and gets a value or a problem back.
// Numbers and percentages go through the exact decimal (big.js inside `GridDecimal`), money through `Money` with the
// currency's ISO 4217 exponent, so "12.345" in MYR is refused rather than rounded, and no float ever carries money.
// The text an editor opens with is written the same way back, so opening and committing changes nothing.

import { z } from "zod";

import { MS_PER_DAY } from "../../time/units";
import { instantOfWallClock, localDateInTimeZone, wallClockAsUtcMs } from "../../time/wall-clock";
import { GridDecimal } from "../decimal/decimal";
import { resolveCurrencyUnit, type CurrencyMinorUnitLookup, type CurrencyUnit } from "../money/currency";
import { Money } from "../money/money";
import { gridErr, gridOk, type GridResult } from "../types/grid-result";
import type { GridEditProblem } from "./edit-problem";
import type { GridEditValue } from "./edit-value";

/** How the viewer writes numbers: the decimal mark and the grouping mark, as `Intl` gives them for the locale. */
export interface GridNumberSeparators {
  readonly decimal: string;
  readonly group: string;
}

/** The separators of plain English numbers. */
export const GRID_PLAIN_SEPARATORS: GridNumberSeparators = { decimal: ".", group: "," };

/** The longest text a number editor reads; a longer draft is not a number. */
export const GRID_MAX_NUMBER_INPUT_LENGTH = 100;

/** A value read from typed text: the value (`null` for an empty cell), or why not. */
export type GridEditReading<TValue> = GridResult<TValue | null, GridEditProblem>;

const NOT_A_NUMBER: GridEditProblem = { code: "not-a-number" };

/** Spaces of every kind, which some locales group digits with (`1 234,5`). */
const SPACES = /[\s\u00a0\u202f]/gu;

/** Every occurrence of `mark` in `text` replaced by `replacement`. */
function replaceMark(text: string, mark: string, replacement: string): string {
  return mark === "" ? text : text.split(mark).join(replacement);
}

/**
 * Typed text as the decimal parser reads it (`-1234.5`), or `null` when it is too long to be a number: the grouping
 * marks and spaces go, the viewer's decimal mark becomes a point, and a unicode minus becomes a hyphen.
 */
export function normalizeGridNumberText(text: string, separators: GridNumberSeparators): string | null {
  const trimmed = text.trim();
  if (trimmed.length > GRID_MAX_NUMBER_INPUT_LENGTH) return null;
  const grouped = separators.group === separators.decimal ? trimmed : replaceMark(trimmed, separators.group, "");
  return replaceMark(grouped.replace(SPACES, ""), separators.decimal, ".").replace("\u2212", "-");
}

/** The exact decimal typed, or a problem; empty text is an empty cell. */
function readDecimal(text: string, separators: GridNumberSeparators): GridEditReading<GridDecimal> {
  if (text.trim() === "") return gridOk(null);
  const plain = normalizeGridNumberText(text, separators);
  if (plain === null) return gridErr(NOT_A_NUMBER);
  const parsed = GridDecimal.parse(plain);
  return parsed.ok ? gridOk(parsed.value) : gridErr(NOT_A_NUMBER);
}

/** A decimal as a finite float, or a problem when it is too large to be one. */
function finiteOf(decimal: GridDecimal): GridEditReading<number> {
  const value = decimal.toApproximateNumber();
  return Number.isFinite(value) ? gridOk(value) : gridErr(NOT_A_NUMBER);
}

/** How a number column reads what is typed. */
export interface GridNumberInputOptions {
  /** Only whole numbers. */
  readonly integer?: boolean | undefined;
}

/** A number typed into a number cell: `"1,234.5"` is 1234.5 with English separators. Empty text is `null`. */
export function parseGridNumberInput(
  text: string,
  separators: GridNumberSeparators,
  options: GridNumberInputOptions = {},
): GridEditReading<number> {
  const read = readDecimal(text, separators);
  if (!read.ok) return read;
  if (read.value === null) return gridOk(null);
  if (options.integer === true && !read.value.equals(read.value.round(0, "toward-zero"))) return gridErr({ code: "not-whole" });
  return finiteOf(read.value);
}

/** What a percentage cell stores: percent units (`12.5` is 12.5 %) or a ratio (`0.125` is 12.5 %). */
export type GridPercentInput = "percent" | "ratio";

const HUNDRED = GridDecimal.fromBigInt(100n);
const HUNDREDTH = GridDecimal.fromScaledBigInt(1n, 2);

/** A percentage typed into a percent cell (`"12.5"` or `"12.5 %"`), stored as the column keeps it. Empty text is `null`. */
export function parseGridPercentInput(
  text: string,
  separators: GridNumberSeparators,
  input: GridPercentInput,
): GridEditReading<number> {
  const read = readDecimal(text.replace(/%\s*$/u, ""), separators);
  if (!read.ok) return read;
  if (read.value === null) return gridOk(null);
  if (input === "percent") return finiteOf(read.value);
  return finiteOf(read.value.times(HUNDREDTH));
}

/** The unit of `currency`, or `null` when the code is not one the lookup knows. */
export function gridEditCurrencyUnit(currency: string, lookup: CurrencyMinorUnitLookup): CurrencyUnit | null {
  const unit = resolveCurrencyUnit(currency, lookup);
  return unit.ok ? unit.value : null;
}

/**
 * An amount typed into a money cell, stored as a whole number of the currency's minor units (answer 42): `"12.30"` in
 * MYR is 1230, `"100"` in JPY is 100. More places than the currency has are refused, never rounded.
 */
export function parseGridMoneyInput(text: string, separators: GridNumberSeparators, unit: CurrencyUnit): GridEditReading<number> {
  if (text.trim() === "") return gridOk(null);
  const plain = normalizeGridNumberText(text, separators);
  if (plain === null) return gridErr(NOT_A_NUMBER);
  const money = Money.parse(plain, unit);
  if (!money.ok) {
    return money.error.kind === "too-precise" ? gridErr({ code: "too-precise", places: unit.exponent }) : gridErr(NOT_A_NUMBER);
  }
  const minor = money.value.toSafeMinorNumber();
  return minor === null ? gridErr(NOT_A_NUMBER) : gridOk(minor);
}

/** Plain decimal text with the viewer's decimal mark, and no grouping, so it reads back the same. */
function withMark(plain: string, separators: GridNumberSeparators): string {
  return replaceMark(plain, ".", separators.decimal);
}

/** The text a number editor opens with: the value in plain notation with the viewer's decimal mark; empty for none. */
export function gridNumberDraft(value: number | null, separators: GridNumberSeparators): string {
  if (value === null || !Number.isFinite(value)) return "";
  return withMark(GridDecimal.fromFiniteNumber(value).toString(), separators);
}

/** The text a percent editor opens with, in percent units whatever the column stores. */
export function gridPercentDraft(value: number | null, separators: GridNumberSeparators, input: GridPercentInput): string {
  if (value === null || !Number.isFinite(value)) return "";
  const decimal = GridDecimal.fromFiniteNumber(value);
  return withMark((input === "ratio" ? decimal.times(HUNDRED) : decimal).toString(), separators);
}

/** A count of minor units: a safe whole number. */
const MinorSchema = z.number().int();

/** The text a money editor opens with: the amount in major units with the currency's places (`"12.30"`); empty for none. */
export function gridMoneyDraft(value: number | null, separators: GridNumberSeparators, unit: CurrencyUnit): string {
  const minor = MinorSchema.safeParse(value);
  if (!minor.success) return "";
  return withMark(Money.ofMinor(BigInt(minor.data), unit).toDecimalString(), separators);
}

/** Text typed into a text cell, trimmed at the ends; empty text is `null` unless the column keeps empty text. */
export function parseGridTextInput(text: string, options: { readonly emptyAs?: "null" | "text" } = {}): GridEditReading<string> {
  const trimmed = text.trim();
  if (trimmed === "" && options.emptyAs !== "text") return gridOk(null);
  return gridOk(trimmed);
}

/** A calendar day, `YYYY-MM-DD`. */
const LocalDaySchema = z.iso.date();

/**
 * The day a date editor opens on (`YYYY-MM-DD`), or `null` for none: an instant's day on the viewer's wall clock
 * (answer 2), or a calendar date as it is.
 */
export function gridDateDraft(value: GridEditValue, timeZone: string, dateOnly: boolean): string | null {
  if (dateOnly) {
    const day = LocalDaySchema.safeParse(value);
    return day.success ? day.data : null;
  }
  const instant = z.number().finite().safeParse(value);
  return instant.success ? localDateInTimeZone(instant.data, timeZone) : null;
}

/**
 * The value a picked day (`YYYY-MM-DD`, or `null` for none) stores: the day itself for a calendar-date column, or an
 * instant in epoch milliseconds that keeps the time of day the cell had (midnight when it had none), in the viewer's
 * zone, so moving a 14:30 meeting to another day keeps it at 14:30.
 */
export function parseGridDateInput(
  day: string | null,
  options: { readonly timeZone: string; readonly dateOnly: boolean; readonly previous: GridEditValue },
): GridEditReading<string | number> {
  if (day === null) return gridOk(null);
  const parsed = LocalDaySchema.safeParse(day);
  if (!parsed.success) return gridErr({ code: "invalid-format" });
  if (options.dateOnly) return gridOk(parsed.data);
  const previous = z.number().finite().safeParse(options.previous);
  const wallClock = previous.success ? wallClockAsUtcMs(previous.data, options.timeZone) : 0;
  const timeOfDay = ((wallClock % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;
  return gridOk(instantOfWallClock(Date.parse(`${parsed.data}T00:00:00.000Z`) + timeOfDay, options.timeZone));
}
