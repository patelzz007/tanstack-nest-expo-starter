// A currency as money needs it: its ISO 4217 code and its minor-unit exponent (`n` minor units are `n / 10^exponent`
// major units). The exponent comes in through a lookup port, so this module holds no currency table: the ISO 4217
// table is the formatting module's, and an app may supply its own.

import { z } from "zod";

import type { MoneyResult } from "./money-error";

/** An ISO 4217 alphabetic code: three capital letters (`MYR`, `JPY`, `KWD`). */
export const CurrencyCodeSchema = z.string().regex(/^[A-Z]{3}$/);

/** The exponents ISO 4217 uses: 0 (JPY), 2 (MYR), 3 (KWD) and 4 (CLF, UYW). */
export const MinorUnitExponentSchema = z.number().int().min(0).max(4);

/** A currency's code and its minor-unit exponent. */
export const CurrencyUnitSchema = z.object({ code: CurrencyCodeSchema, exponent: MinorUnitExponentSchema }).readonly();

/** One currency as money needs it. */
export type CurrencyUnit = z.infer<typeof CurrencyUnitSchema>;

/**
 * The port through which money learns a currency's minor-unit exponent. The formatting module's ISO 4217 table is
 * the grid's adapter; `undefined` means the currency is unknown to it.
 */
export interface CurrencyMinorUnitLookup {
  readonly minorUnitExponent: (code: string) => number | undefined;
}

/** The unit of `code`: its exponent from `lookup`, or why there is none. */
export function resolveCurrencyUnit(code: string, lookup: CurrencyMinorUnitLookup): MoneyResult<CurrencyUnit> {
  if (!CurrencyCodeSchema.safeParse(code).success) {
    return { ok: false, error: { kind: "invalid-currency-code", code } };
  }
  const exponent = lookup.minorUnitExponent(code);
  if (exponent === undefined) {
    return { ok: false, error: { kind: "unknown-currency", code } };
  }
  const unit = CurrencyUnitSchema.safeParse({ code, exponent });
  return unit.success ? { ok: true, value: unit.data } : { ok: false, error: { kind: "invalid-exponent", code, exponent } };
}
