// The grid's exact decimal number: an immutable value object over big.js, so a total, an average or a percentage is
// computed in base ten and never through a float. big.js stays an implementation detail of this file (ADR draft
// "decimal and money model"): no other module sees its type, so it could be replaced by decimal.js or an in-house
// scaled-bigint routine without touching a caller. Every operation that can lose digits takes a scale and a rounding
// mode; the rest (plus, minus, times, comparisons) are exact.

import { GRID_DECIMAL_MAX_SCALE } from "@repo/contracts";
import BigJs from "big.js";

import type { GridRoundingMode } from "./rounding";

/** The bounds on what a decimal may be parsed from, so a hostile input cannot make a value too large to print. */
export interface DecimalLimits {
  /** The longest text (after trimming) that is parsed. */
  readonly maxInputLength: number;
  /** The largest power of ten, either way, that a parsed value may reach (`1e1000`, `1e-1000`). */
  readonly maxExponent: number;
  /** The most decimal places a division or a rounding keeps. A larger scale is clamped to it. */
  readonly maxScale: number;
  /** The most characters of a refused input that its report keeps. */
  readonly maxPreviewLength: number;
}

/** The grid's decimal bounds. */
export const DECIMAL_LIMITS: DecimalLimits = {
  maxInputLength: 400,
  maxExponent: 1000,
  maxScale: GRID_DECIMAL_MAX_SCALE,
  maxPreviewLength: 40,
};

/** What a decimal may be parsed from. A number is read through its shortest round-trip text (`0.1` is `"0.1"`). */
export type DecimalInput = string | number | bigint;

/**
 * Why a value is not a decimal:
 * - `not-a-number`: it is not decimal notation (`"abc"`, `"1,000"`, `"0x10"`, `NaN`, `Infinity`, `""`).
 * - `too-long`: its text is longer than {@link DecimalLimits.maxInputLength}.
 * - `out-of-range`: its magnitude passes {@link DecimalLimits.maxExponent}.
 */
export type DecimalParseFailureReason = "not-a-number" | "too-long" | "out-of-range";

/** A refused input: why, and its text shortened for a report. */
export interface DecimalParseFailure {
  readonly reason: DecimalParseFailureReason;
  readonly preview: string;
}

/** The outcome of parsing a decimal: the value, or why there is none. Never thrown. */
export type DecimalParseResult =
  | { readonly ok: true; readonly value: GridDecimal }
  | { readonly ok: false; readonly error: DecimalParseFailure };

/** Plain decimal notation with an optional exponent: `12`, `-0.5`, `.5`, `5.`, `1.5e3`. No grouping separators. */
const DECIMAL_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

/** A private big.js constructor: the grid sets its division places and rounding without touching the global one. */
const ExactBig: BigJs.BigConstructor = BigJs();

/** big.js's code for each rounding mode. */
const BIG_ROUNDING: Readonly<Record<GridRoundingMode, BigJs.RoundingMode>> = {
  "half-even": ExactBig.roundHalfEven,
  "half-up": ExactBig.roundHalfUp,
  "toward-zero": ExactBig.roundDown,
  "away-from-zero": ExactBig.roundUp,
};

/**
 * The most places a significant-digit division or a place rounding may use, either side of the point. Every decimal is
 * within `10^±maxExponent`, so this is enough for any of them and still bounded.
 */
const MAX_PLACES = DECIMAL_LIMITS.maxExponent * 2;

/** A whole number of places between `-MAX_PLACES` and `MAX_PLACES`. */
function clampPlaces(places: number): number {
  return Math.min(MAX_PLACES, Math.max(-MAX_PLACES, Math.trunc(places)));
}

/** A scale as a whole number of places between 0 and {@link DecimalLimits.maxScale}. */
function clampScale(scale: number): number {
  return Math.min(DECIMAL_LIMITS.maxScale, Math.max(0, Math.trunc(scale)));
}

/** The text of a refused input, cut to {@link DecimalLimits.maxPreviewLength} characters. */
export function previewDecimalInput(text: string): string {
  return text.length > DECIMAL_LIMITS.maxPreviewLength ? `${text.slice(0, DECIMAL_LIMITS.maxPreviewLength)}…` : text;
}

/** An exact, immutable decimal number. Build one with {@link GridDecimal.parse}, `zero` or `fromBigInt`. */
export class GridDecimal {
  readonly #value: BigJs.Big;

  /** Wraps a big.js value, dropping the sign of a zero so `-0` and `0` are one value. */
  private constructor(value: BigJs.Big) {
    this.#value = value.eq(0) ? new ExactBig(0) : value;
  }

  /** Parses decimal text, a number or a bigint. Returns why when the input is not a finite decimal within bounds. */
  public static parse(input: DecimalInput): DecimalParseResult {
    const text = String(input).trim();
    if (text.length > DECIMAL_LIMITS.maxInputLength) {
      return { ok: false, error: { reason: "too-long", preview: previewDecimalInput(text) } };
    }
    if (!DECIMAL_PATTERN.test(text)) {
      return { ok: false, error: { reason: "not-a-number", preview: previewDecimalInput(text) } };
    }
    const value = new ExactBig(text.startsWith("+") ? text.slice(1) : text);
    if (Math.abs(value.e) > DECIMAL_LIMITS.maxExponent) {
      return { ok: false, error: { reason: "out-of-range", preview: previewDecimalInput(text) } };
    }
    return { ok: true, value: new GridDecimal(value) };
  }

  /** Zero. */
  public static zero(): GridDecimal {
    return new GridDecimal(new ExactBig(0));
  }

  /**
   * A finite float, read through its shortest round-trip text: `0.1` is exactly `0.1`, not `0.1000000000000000055…`.
   * Every finite double is within the parse bounds, so this never fails. A spreadsheet's number model reads its
   * operands this way. The caller passes a finite number only.
   */
  public static fromFiniteNumber(value: number): GridDecimal {
    return new GridDecimal(new ExactBig(value));
  }

  /** The integer `value`, exactly, at any size. */
  public static fromBigInt(value: bigint): GridDecimal {
    return new GridDecimal(new ExactBig(value.toString()));
  }

  /** `units / 10^scale`, exactly: `fromScaledBigInt(1234n, 2)` is `12.34` (minor units to major units). */
  public static fromScaledBigInt(units: bigint, scale: number): GridDecimal {
    return new GridDecimal(new ExactBig(`${units.toString()}e-${clampScale(scale)}`));
  }

  /** `this × 10^scale`, rounded to an integer with `mode`: `12.345` at scale 2 is `1234n` or `1235n` (major to minor). */
  public toScaledBigInt(scale: number, mode: GridRoundingMode): bigint {
    return BigInt(
      this.#value
        .times(new ExactBig(`1e${clampScale(scale)}`))
        .round(0, BIG_ROUNDING[mode])
        .toFixed(0),
    );
  }

  /** This plus `other`, exactly. */
  public plus(other: GridDecimal): GridDecimal {
    return new GridDecimal(this.#value.plus(other.#value));
  }

  /** This minus `other`, exactly. */
  public minus(other: GridDecimal): GridDecimal {
    return new GridDecimal(this.#value.minus(other.#value));
  }

  /** This times `other`, exactly. */
  public times(other: GridDecimal): GridDecimal {
    return new GridDecimal(this.#value.times(other.#value));
  }

  /**
   * This divided by `other`, to `scale` decimal places, rounded with `mode`. A division by zero has no decimal
   * value: it gives `null`, which the caller reports as a value of its own (aggregates say `division-by-zero`).
   */
  public dividedBy(other: GridDecimal, scale: number, mode: GridRoundingMode): GridDecimal | null {
    if (other.isZero()) {
      return null;
    }
    ExactBig.DP = clampScale(scale);
    ExactBig.RM = BIG_ROUNDING[mode];
    return new GridDecimal(this.#value.div(other.#value));
  }

  /**
   * This divided by `other`, keeping at least `digits` significant digits whatever the quotient's size, rounded with
   * `mode`: `1e-300 / 3` keeps its digits where a fixed scale would give 0. `null` for a zero divisor.
   */
  public dividedToSignificantDigits(other: GridDecimal, digits: number, mode: GridRoundingMode): GridDecimal | null {
    if (other.isZero()) {
      return null;
    }
    const quotientExponent = this.#value.e - other.#value.e;
    ExactBig.DP = Math.max(0, clampPlaces(Math.trunc(digits) - quotientExponent + 1));
    ExactBig.RM = BIG_ROUNDING[mode];
    return new GridDecimal(this.#value.div(other.#value));
  }

  /**
   * This rounded to `places` decimal places with `mode`, where a negative count rounds to tens, hundreds and so on
   * (`1250` to -2 places is `1300` half-up), as a spreadsheet's ROUND does. Places are clamped to the decimal bounds.
   */
  public roundToPlaces(places: number, mode: GridRoundingMode): GridDecimal {
    return new GridDecimal(this.#value.round(clampPlaces(places), BIG_ROUNDING[mode]));
  }

  /** This rounded to `scale` decimal places with `mode`. */
  public round(scale: number, mode: GridRoundingMode): GridDecimal {
    return new GridDecimal(this.#value.round(clampScale(scale), BIG_ROUNDING[mode]));
  }

  /** The negation of this. */
  public negated(): GridDecimal {
    return new GridDecimal(this.#value.neg());
  }

  /** The absolute value of this. */
  public abs(): GridDecimal {
    return new GridDecimal(this.#value.abs());
  }

  /** -1, 0 or 1 as this is less than, equal to or greater than `other`. `1.10` equals `1.1`. */
  public compare(other: GridDecimal): -1 | 0 | 1 {
    if (this.#value.lt(other.#value)) {
      return -1;
    }
    return this.#value.gt(other.#value) ? 1 : 0;
  }

  /** Whether this and `other` are the same number. */
  public equals(other: GridDecimal): boolean {
    return this.#value.eq(other.#value);
  }

  /** Whether this is zero. */
  public isZero(): boolean {
    return this.#value.eq(0);
  }

  /** Whether this is below zero. */
  public isNegative(): boolean {
    return this.#value.lt(0);
  }

  /** -1, 0 or 1 by the sign of this. */
  public sign(): -1 | 0 | 1 {
    if (this.isZero()) {
      return 0;
    }
    return this.isNegative() ? -1 : 1;
  }

  /** How many decimal places this has, trailing zeros not counted (`1.250` has 2). */
  public scale(): number {
    return Math.max(0, this.#value.c.length - this.#value.e - 1);
  }

  /** This rounded to an integer with `mode`, as a bigint. */
  public toBigInt(mode: GridRoundingMode): bigint {
    return BigInt(this.round(0, mode).#value.toFixed(0));
  }

  /** This in plain notation with exactly `scale` places, rounded with `mode`. A rounded zero has no minus sign. */
  public toFixed(scale: number, mode: GridRoundingMode): string {
    const places = clampScale(scale);
    return this.round(places, mode).#value.toFixed(places);
  }

  /** This in plain notation (never exponential), with no trailing zeros: the canonical text of the value. */
  public toString(): string {
    return this.#value.toFixed();
  }

  /** The canonical text, so a decimal serialises as a string and never as a lossy JSON number. */
  public toJSON(): string {
    return this.toString();
  }

  /** The nearest float. Lossy: only for drawing (a chart's height, a bar's width), never for arithmetic or display text. */
  public toApproximateNumber(): number {
    return this.#value.toNumber();
  }
}
