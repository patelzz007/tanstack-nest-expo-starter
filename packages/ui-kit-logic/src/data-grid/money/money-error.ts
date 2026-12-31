// What can go wrong with money, as values: no money operation throws for bad input.

/**
 * Why a money operation has no result:
 * - `invalid-currency-code`: the code is not three capital letters.
 * - `unknown-currency`: the lookup does not know the code.
 * - `invalid-exponent`: the lookup gave an exponent ISO 4217 never uses (outside 0–4).
 * - `invalid-amount`: the text is not a plain decimal amount (no exponent, no grouping separators).
 * - `unsafe-integer`: a number of minor units is not a safe integer; pass a bigint instead.
 * - `too-precise`: the text has more places than the currency, and no rounding mode was given.
 * - `currency-mismatch`: two amounts are in different currencies (or the same code with different exponents).
 * - `invalid-ratios`: an allocation's ratios are empty, too many, negative or fractional, or add up to zero.
 */
export type MoneyError =
  | { readonly kind: "invalid-currency-code"; readonly code: string }
  | { readonly kind: "unknown-currency"; readonly code: string }
  | { readonly kind: "invalid-exponent"; readonly code: string; readonly exponent: number }
  | { readonly kind: "invalid-amount"; readonly preview: string }
  | { readonly kind: "unsafe-integer"; readonly value: number }
  | { readonly kind: "too-precise"; readonly preview: string; readonly exponent: number }
  | { readonly kind: "currency-mismatch"; readonly left: string; readonly right: string }
  | { readonly kind: "invalid-ratios"; readonly reason: "empty" | "too-many" | "negative-or-fractional" | "zero-sum" };

/** The outcome of a money operation: the value, or the error that stopped it. */
export type MoneyResult<TValue> =
  | { readonly ok: true; readonly value: TValue }
  | { readonly ok: false; readonly error: MoneyError };
