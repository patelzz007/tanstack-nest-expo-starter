// The grid's adapter of money's `CurrencyMinorUnitLookup` port: the ISO 4217 table of the formatting module (Phase 0
// answer 11, any ISO 4217 code). Money holds no currency table of its own, so an app that sells in other currencies, or
// a test, can hand money another lookup.

import { minorUnitExponentOf } from "../format/currency";
import type { CurrencyMinorUnitLookup } from "../money/currency";

/** The exponent ISO 4217 gives `code` (`JPY` 0, `MYR` 2, `KWD` 3), or `undefined` for a code it does not list. */
function iso4217MinorUnitExponent(code: string): number | undefined {
  const lookup = minorUnitExponentOf(code);
  return lookup.kind === "known" ? lookup.exponent : undefined;
}

/** Money's minor units from the ISO 4217 table. */
export const iso4217CurrencyMinorUnitLookup: CurrencyMinorUnitLookup = { minorUnitExponent: iso4217MinorUnitExponent };
