// Money as the grid computes it: a whole number of minor units (a bigint, so a total may pass
// Number.MAX_SAFE_INTEGER) in one currency. Adding, subtracting, comparing and allocating are exact integer
// arithmetic; the only lossy steps (reading text with more places than the currency, multiplying by a decimal rate,
// converting from a decimal) take a rounding mode. Formatting for display is the formatting module's job.

import { GridDecimal } from "../decimal/decimal";
import { divideBigIntRounded, type GridRoundingMode } from "../decimal/rounding";
import type { CurrencyUnit } from "./currency";
import type { MoneyResult } from "./money-error";

/** The bounds on money input. */
export interface MoneyLimits {
  /** The longest amount text that is parsed. */
  readonly maxInputLength: number;
  /** The most parts one allocation may make. */
  readonly maxAllocationParts: number;
}

/** The grid's money bounds. */
export const MONEY_LIMITS: MoneyLimits = { maxInputLength: 400, maxAllocationParts: 10_000 };

/** How {@link Money.parse} treats more places than the currency has. */
export interface MoneyParseOptions {
  /** Round extra places with this mode. Without it, extra (non-zero) places are an error: parsing stays exact. */
  readonly rounding?: GridRoundingMode;
}

/** Money as JSON: the code, the amount as exact decimal text, and the minor units as integer text. Never a float. */
export interface MoneyJson {
  readonly currency: string;
  readonly amount: string;
  readonly minor: string;
}

/** A plain decimal amount: an optional sign, digits, and an optional point with digits. No exponent, no separators. */
const AMOUNT_PATTERN = /^(?<sign>[+-])?(?<whole>\d*)(?:\.(?<fraction>\d*))?$/;

/** The text of a refused amount, cut short for a report. */
function preview(text: string): string {
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

/** Whether two units are the same currency with the same exponent. */
function sameUnit(left: CurrencyUnit, right: CurrencyUnit): boolean {
  return left.code === right.code && left.exponent === right.exponent;
}

/** An amount of money in one currency. Immutable; build one with `parse`, `ofMinor`, `ofMinorNumber` or `zero`. */
export class Money {
  public readonly unit: CurrencyUnit;
  public readonly minor: bigint;

  /** Holds an amount that the factories have checked. */
  private constructor(minor: bigint, unit: CurrencyUnit) {
    this.minor = minor;
    this.unit = unit;
  }

  /** `minor` minor units of `unit`. Any bigint is valid. */
  public static ofMinor(minor: bigint, unit: CurrencyUnit): Money {
    return new Money(minor, unit);
  }

  /** `minor` minor units of `unit`, when `minor` is a safe integer. A larger amount must come as a bigint. */
  public static ofMinorNumber(minor: number, unit: CurrencyUnit): MoneyResult<Money> {
    return Number.isSafeInteger(minor)
      ? { ok: true, value: new Money(BigInt(minor), unit) }
      : { ok: false, error: { kind: "unsafe-integer", value: minor } };
  }

  /** Zero in `unit`. */
  public static zero(unit: CurrencyUnit): Money {
    return new Money(0n, unit);
  }

  /**
   * Reads a plain decimal amount (`"12.34"`, `"-0.05"`, `".5"`) in `unit`, exactly. Trailing zeros past the currency's
   * places are fine; other extra places are an error unless `options.rounding` says how to round them.
   */
  public static parse(text: string, unit: CurrencyUnit, options: MoneyParseOptions = {}): MoneyResult<Money> {
    const trimmed = text.trim();
    const groups = trimmed.length <= MONEY_LIMITS.maxInputLength ? AMOUNT_PATTERN.exec(trimmed)?.groups : undefined;
    const whole = groups?.whole ?? "";
    const fraction = (groups?.fraction ?? "").replace(/0+$/, "");
    if (groups === undefined || whole.length + (groups.fraction ?? "").length === 0) {
      return { ok: false, error: { kind: "invalid-amount", preview: preview(trimmed) } };
    }
    const sign = groups.sign === "-" ? -1n : 1n;
    const digits = BigInt(`${whole}${fraction}` || "0");
    const places = fraction.length;
    if (places <= unit.exponent) {
      return { ok: true, value: new Money(sign * digits * 10n ** BigInt(unit.exponent - places), unit) };
    }
    if (options.rounding === undefined) {
      return { ok: false, error: { kind: "too-precise", preview: preview(trimmed), exponent: unit.exponent } };
    }
    return {
      ok: true,
      value: new Money(divideBigIntRounded(sign * digits, 10n ** BigInt(places - unit.exponent), options.rounding), unit),
    };
  }

  /** The amount `decimal` (in major units) in `unit`, rounded to a whole minor unit with `rounding`. */
  public static fromDecimal(decimal: GridDecimal, unit: CurrencyUnit, rounding: GridRoundingMode): Money {
    return new Money(decimal.toScaledBigInt(unit.exponent, rounding), unit);
  }

  /** The sum of `amounts`, all in `unit`; zero for none. */
  public static sum(amounts: readonly Money[], unit: CurrencyUnit): MoneyResult<Money> {
    let total = 0n;
    for (const amount of amounts) {
      if (!sameUnit(amount.unit, unit)) {
        return { ok: false, error: { kind: "currency-mismatch", left: unit.code, right: amount.unit.code } };
      }
      total += amount.minor;
    }
    return { ok: true, value: new Money(total, unit) };
  }

  /** This plus `other`, which must be in the same currency. */
  public plus(other: Money): MoneyResult<Money> {
    return this.combine(other, other.minor);
  }

  /** This minus `other`, which must be in the same currency. */
  public minus(other: Money): MoneyResult<Money> {
    return this.combine(other, -other.minor);
  }

  /** The negation of this. */
  public negated(): Money {
    return new Money(-this.minor, this.unit);
  }

  /** This times a whole number, exactly. */
  public timesInteger(factor: bigint): Money {
    return new Money(this.minor * factor, this.unit);
  }

  /** This times a decimal (a rate, a quantity), rounded to a whole minor unit with `rounding`. */
  public times(factor: GridDecimal, rounding: GridRoundingMode): Money {
    return Money.fromDecimal(this.toDecimal().times(factor), this.unit, rounding);
  }

  /**
   * Splits this by integer `ratios` so the parts always add up to this exactly: each part gets its share rounded
   * down, then the minor units left over go one each to the parts with the largest remainders (ties to the earlier
   * part). A negative amount is split as its absolute value, then negated. `[1, 1, 1]` of 100.00 is 33.34, 33.33, 33.33.
   */
  public allocate(ratios: readonly number[]): MoneyResult<readonly Money[]> {
    if (ratios.length === 0) {
      return { ok: false, error: { kind: "invalid-ratios", reason: "empty" } };
    }
    if (ratios.length > MONEY_LIMITS.maxAllocationParts) {
      return { ok: false, error: { kind: "invalid-ratios", reason: "too-many" } };
    }
    if (!ratios.every((ratio) => Number.isSafeInteger(ratio) && ratio >= 0)) {
      return { ok: false, error: { kind: "invalid-ratios", reason: "negative-or-fractional" } };
    }
    const weights = ratios.map((ratio) => BigInt(ratio));
    const weightSum = weights.reduce((total, weight) => total + weight, 0n);
    if (weightSum === 0n) {
      return { ok: false, error: { kind: "invalid-ratios", reason: "zero-sum" } };
    }
    const negative = this.minor < 0n;
    const amount = negative ? -this.minor : this.minor;
    const shares = weights.map((weight, index) => ({
      index,
      share: (amount * weight) / weightSum,
      remainder: (amount * weight) % weightSum,
    }));
    let leftover = amount - shares.reduce((total, { share }) => total + share, 0n);
    // A copy sorted as a statement: Hermes, React Native's engine, has no `toSorted`.
    const byRemainder = [...shares];
    byRemainder.sort((left, right) => {
      if (left.remainder === right.remainder) {
        return left.index - right.index;
      }
      return left.remainder > right.remainder ? -1 : 1;
    });
    const extra = new Set<number>();
    for (const { index } of byRemainder) {
      if (leftover === 0n) {
        break;
      }
      extra.add(index);
      leftover -= 1n;
    }
    return {
      ok: true,
      value: shares.map(({ index, share }) => {
        const part = extra.has(index) ? share + 1n : share;
        return new Money(negative ? -part : part, this.unit);
      }),
    };
  }

  /** Splits this into `parts` equal parts that add up exactly (see {@link Money.allocate}). */
  public split(parts: number): MoneyResult<readonly Money[]> {
    if (Number.isSafeInteger(parts) && parts > MONEY_LIMITS.maxAllocationParts) {
      return { ok: false, error: { kind: "invalid-ratios", reason: "too-many" } };
    }
    if (!Number.isSafeInteger(parts)) {
      return { ok: false, error: { kind: "invalid-ratios", reason: "negative-or-fractional" } };
    }
    return this.allocate(Array.from({ length: Math.max(0, parts) }, () => 1));
  }

  /** -1, 0 or 1 as this is less than, equal to or greater than `other`, which must be in the same currency. */
  public compare(other: Money): MoneyResult<-1 | 0 | 1> {
    if (!sameUnit(this.unit, other.unit)) {
      return { ok: false, error: { kind: "currency-mismatch", left: this.unit.code, right: other.unit.code } };
    }
    if (this.minor === other.minor) {
      return { ok: true, value: 0 };
    }
    return { ok: true, value: this.minor < other.minor ? -1 : 1 };
  }

  /** Whether this and `other` are the same amount in the same currency. */
  public equals(other: Money): boolean {
    return sameUnit(this.unit, other.unit) && this.minor === other.minor;
  }

  /** Whether this is zero. */
  public isZero(): boolean {
    return this.minor === 0n;
  }

  /** Whether this is below zero. */
  public isNegative(): boolean {
    return this.minor < 0n;
  }

  /** The minor units as a number, or `null` when they are not a safe integer. */
  public toSafeMinorNumber(): number | null {
    const value = Number(this.minor);
    return Number.isSafeInteger(value) ? value : null;
  }

  /** This in major units, as an exact decimal. */
  public toDecimal(): GridDecimal {
    return GridDecimal.fromScaledBigInt(this.minor, this.unit.exponent);
  }

  /** Exact decimal text with the currency's places: `"12.30"`, `"-0.05"`, `"100"` (JPY), `"1.000"` (KWD). */
  public toDecimalString(): string {
    return this.toDecimal().toFixed(this.unit.exponent, "half-even");
  }

  /** The JSON form: code, exact amount text and minor-unit text. */
  public toJSON(): MoneyJson {
    return { currency: this.unit.code, amount: this.toDecimalString(), minor: this.minor.toString() };
  }

  /** This plus `delta` minor units, when `other` is in the same currency. */
  private combine(other: Money, delta: bigint): MoneyResult<Money> {
    if (!sameUnit(this.unit, other.unit)) {
      return { ok: false, error: { kind: "currency-mismatch", left: this.unit.code, right: other.unit.code } };
    }
    return { ok: true, value: new Money(this.minor + delta, this.unit) };
  }
}
