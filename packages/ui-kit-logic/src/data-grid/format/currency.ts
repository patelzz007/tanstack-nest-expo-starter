/**
 * Currency codes and their minor-unit exponents, for any ISO 4217 currency (Phase 0 answer 11). Money is an integer
 * count of the currency's minor unit (answer 42); the exponent turns it into major units. The exponent comes from the
 * ISO table, never from `Intl`, whose display precision differs from ISO 4217 for several currencies (IQD, for one).
 * `SaleCurrencySchema` in `money/` stays the app's own list of currencies it sells in.
 */
import { CurrencyCodeSchema } from "@repo/contracts";
import { z } from "zod";

import { ISO_4217_MINOR_UNIT_EXPONENTS } from "./iso-4217-table";

// The shape of an ISO 4217 alphabetic code is the wire's, in `@repo/contracts`; the grid uses that one schema.
export { CurrencyCodeSchema };

/** A string shaped like an ISO 4217 code (`MYR`, `JPY`); whether ISO lists it is {@link minorUnitExponentOf}'s answer. */
export type CurrencyCode = z.output<typeof CurrencyCodeSchema>;

/** What the ISO table says about one code: its exponent, or that it is not an active currency with a minor unit. */
export type MinorUnitLookup =
  | { readonly kind: "known"; readonly code: CurrencyCode; readonly exponent: number }
  | { readonly kind: "unknown"; readonly code: string };

/**
 * The ISO 4217 minor-unit exponent of `code`: `JPY` 0, `MYR` 2, `KWD` 3, `CLF` 4. An unknown or malformed code is a
 * result, not an error, so a cell with a bad code renders a placeholder instead of breaking the table. The table is a
 * `Map`, so a code such as `__proto__` can never reach an object's prototype.
 */
export function minorUnitExponentOf(code: string): MinorUnitLookup {
  const parsed = CurrencyCodeSchema.safeParse(code);
  if (!parsed.success) {
    return { kind: "unknown", code };
  }
  const exponent = ISO_4217_MINOR_UNIT_EXPONENTS.get(parsed.data);
  return exponent === undefined ? { kind: "unknown", code } : { kind: "known", code: parsed.data, exponent };
}

/** Whether ISO 4217 lists `code` as an active currency with a minor unit. */
export function isKnownCurrencyCode(code: string): boolean {
  return minorUnitExponentOf(code).kind === "known";
}

/** Every currency code the table holds, sorted: for a currency picker or a test that walks them all. */
export function knownCurrencyCodes(): readonly CurrencyCode[] {
  return [...ISO_4217_MINOR_UNIT_EXPONENTS.keys()];
}
