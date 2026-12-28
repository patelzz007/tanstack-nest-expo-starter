import { z } from "zod";

/** Currencies an amount may be written in (ISO 4217). Amounts are always whole minor units. */
export const SaleCurrencySchema = z.enum(["MYR"]);

/** One supported currency code. */
export type SaleCurrency = z.output<typeof SaleCurrencySchema>;

/**
 * ISO 4217 minor-unit exponent of every currency: `n` minor units are `n / 10^exponent` major units. This
 * table, not `Intl`'s display precision, converts the integers an API sends: the two differ for several
 * currencies. A currency added to {@link SaleCurrencySchema} fails to compile until it has an exponent.
 */
export const SALE_CURRENCY_MINOR_UNIT_EXPONENTS: Readonly<Record<SaleCurrency, number>> = { MYR: 2 };
