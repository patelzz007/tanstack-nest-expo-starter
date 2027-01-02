// The exact decimal the grid's analytics aggregate with (#51): sums, averages and extremes of a number or a money field
// are computed in base ten, never through a float, so 0.1 + 0.2 is 0.3 and an average of money is never off by a
// fraction of a sen. big.js stays inside this file, behind its own constructor, so no other module sees its type and
// its global settings are never touched. Every operation is exact; the one that divides rounds once, exactly, to the
// places and the mode it is given.
import type { GridAnalyticsMeasure } from "@repo/contracts";
import BigJs from "big.js";

/** How a division rounds: the modes of the wire. */
export type GridRoundingMode = GridAnalyticsMeasure["rounding"];

/** A private big.js constructor: division truncates to whole numbers, and nothing global changes. */
const ExactBig: BigJs.BigConstructor = BigJs();
ExactBig.DP = 0;
ExactBig.RM = ExactBig.roundDown;

const ZERO = new ExactBig(0);
const TWO = new ExactBig(2);

/** An exact decimal number. Immutable. */
export class GridExactDecimal {
  private constructor(private readonly value: BigJs.Big) {}

  /** Zero. */
  public static readonly zero: GridExactDecimal = new GridExactDecimal(ZERO);

  /** The decimal a finite number's shortest round-trip text writes (`0.1` is exactly 0.1), or `null` for NaN or ±∞. */
  public static of(value: number): GridExactDecimal | null {
    return Number.isFinite(value) ? new GridExactDecimal(new ExactBig(value)) : null;
  }

  /** The decimal of canonical wire text (`DecimalWireSchema`), which a schema has checked. */
  public static ofWire(text: string): GridExactDecimal {
    return new GridExactDecimal(new ExactBig(text));
  }

  /** This times ten to the power `places`: `1500.5` shifted by 2 is `150050`, major units to minor. */
  public shifted(places: number): GridExactDecimal {
    return new GridExactDecimal(this.value.times(new ExactBig(`1e${String(places)}`)));
  }

  /** The sum. */
  public plus(other: GridExactDecimal): GridExactDecimal {
    return new GridExactDecimal(this.value.plus(other.value));
  }

  /** The product, exact. */
  public times(other: GridExactDecimal): GridExactDecimal {
    return new GridExactDecimal(this.value.times(other.value));
  }

  /** -1, 0 or 1, as this is below, equal to or above `other`. */
  public compare(other: GridExactDecimal): number {
    return this.value.cmp(other.value);
  }

  /** Whether it has no fraction. */
  public isInteger(): boolean {
    return this.value.mod(1).eq(ZERO);
  }

  /**
   * This divided by a positive whole `count`, rounded once to `scale` places with `mode`. The quotient is truncated,
   * then the remainder decides: the exact answer is never rounded twice.
   */
  public dividedBy(count: number, scale: number, mode: GridRoundingMode): GridExactDecimal {
    return this.divide(new ExactBig(count), scale, mode);
  }

  /**
   * This as a share of `base` (a quarter is `0.25`), rounded once to `scale` places with `mode`; `null` when `base` is
   * zero.
   */
  public ratioTo(base: GridExactDecimal, scale: number, mode: GridRoundingMode): GridExactDecimal | null {
    return base.value.eq(ZERO) ? null : this.divide(base.value, scale, mode);
  }

  /** This divided by a non-zero `divisor`, rounded once: the quotient of the magnitudes is truncated, then signed. */
  private divide(divisor: BigJs.Big, scale: number, mode: GridRoundingMode): GridExactDecimal {
    const by = divisor.abs();
    const scaled = this.value.abs().times(new ExactBig(`1e${String(scale)}`));
    const truncated = scaled.div(by);
    const remainder = scaled.minus(truncated.times(by));
    const half = remainder.times(TWO).cmp(by);
    const odd = !truncated.mod(2).eq(ZERO);
    const away = !remainder.eq(ZERO) && awayFromZero(mode, half, odd);
    const magnitude = (away ? truncated.plus(1) : truncated).times(new ExactBig(`1e-${String(scale)}`));
    return new GridExactDecimal(this.value.lt(ZERO) !== divisor.lt(ZERO) ? magnitude.neg() : magnitude);
  }

  /** Canonical text: no exponent, no trailing zeros, no negative zero (`"-12.5"`, `"0"`), as the wire carries it. */
  public toWire(): string {
    return this.value.eq(ZERO) ? "0" : this.value.toFixed();
  }
}

/**
 * Whether a truncated quotient with a remainder moves one step away from zero. `half` compares twice the remainder
 * with the divisor (a tie is 0); `odd` says whether the truncated quotient is odd.
 */
function awayFromZero(mode: GridRoundingMode, half: number, odd: boolean): boolean {
  switch (mode) {
    case "toward-zero":
      return false;
    case "away-from-zero":
      return true;
    case "half-up":
      return half >= 0;
    case "half-even":
      return half > 0 || (half === 0 && odd);
  }
}
