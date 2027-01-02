// The row shapes of the phone's versions of three business scenarios (issue #51, PRESETS.md "Mobile showcase"): E1
// customer management, E8 approval queue and E10 compliance tracker, and how their money, days and instants read.
// The rows themselves live in the API (`mobile-customers`, `mobile-approvals`, `mobile-controls`): seeded once,
// never real people (answer 25), with "now" fixed at 1 January 2027 00:00 in Kuala Lumpur. The API sorts, filters,
// searches and pages them; each example reads a page through these schemas.

import {
  MOBILE_AS_OF_MS,
  type MobileApprovalRow,
  type MobileControlRow,
  type MobileCustomerRow,
} from "@repo/contracts/showcase/mobile";
import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatInstantValue,
  formatLocalDateValue,
  formatResultText,
  resolveDisplayRegion,
} from "@repo/ui-kit-logic";

/** The demos' "now": 2027-01-01 00:00 in Kuala Lumpur (UTC+8), as the admin showcase's sample data has it. */
export const EXTRA_AS_OF_MS = MOBILE_AS_OF_MS;
/** The demos' locale and currency (answer 27). */
export const EXTRA_LOCALE = "en-MY";
export const EXTRA_CURRENCY = "MYR";

/** One customer. */
export type ExtraCustomer = MobileCustomerRow;

/** One request. */
export type ExtraApproval = MobileApprovalRow;

/** One control. */
export type ExtraControl = MobileControlRow;

const MONEY = CurrencyFormatSpecSchema.parse({});

/** Sen as ringgit in the demos' locale: `RM 1,234.50`. */
export function extraMoneyText(sen: number | null): string {
  return formatResultText(formatCurrencyValue(sen, EXTRA_CURRENCY, MONEY, EXTRA_LOCALE), "—");
}

/** A calendar day (`YYYY-MM-DD`) as the demos' locale writes it, the same in every zone. */
export function extraDateText(date: string): string {
  return formatResultText(formatLocalDateValue(date, "date", EXTRA_LOCALE), "—");
}

/** An instant as a date on the wall clock of `timeZone` (the phone's own zone). */
export function extraInstantText(epochMs: number, timeZone: string): string {
  const region = resolveDisplayRegion({ locale: EXTRA_LOCALE, viewerTimeZone: timeZone });
  return formatResultText(formatInstantValue(epochMs, "date", region), "—");
}
