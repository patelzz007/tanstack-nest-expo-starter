// Scenario 27, Invoice Manager: receivables grouped by their next step, each with a twelve-month timeline, the day it
// is expected to be paid and how risky that is, and balances in several currencies (answer 42, owner answer 11). An
// invoice's `amount` and `balance` are whole minor units of its own `currency` (JPY has none, BHD has three): the demo
// writes them with the currency renderer's `currencyFor`, so their hints' MYR format is only the column's default.
// Every total and KPI is in ringgit, from `balanceMyr`, converted at the fixed demo rates below.

import { minorUnitExponentOf } from "@repo/ui-kit-logic";
import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName } from "../toolkit/sample-names";
import type { SampleRandom } from "../toolkit/sample-random";
import { DAY_MS, instantBetween, SAMPLE_AS_OF_MS, SAMPLE_MONTHS, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { recordId, SAMPLE_CURRENCY, SEN_PER_RINGGIT, sumMinorUnits } from "../toolkit/sample-values";

/** The invoice currencies, and how many ringgit one unit is worth at the demo's fixed rates (not market rates). */
export const INVOICE_RATES: ReadonlyMap<string, number> = new Map([
  ["MYR", 1],
  ["SGD", 3.4],
  ["USD", 4.5],
  ["JPY", 0.03],
  ["BHD", 11.9],
]);

/** Thrown for a currency the demo has no rate or exponent for: a bug in the sample. */
export class InvoiceCurrencyError extends Error {
  public constructor(code: string) {
    super(`The invoice sample has no rate or ISO 4217 exponent for ${code}.`);
    this.name = "InvoiceCurrencyError";
  }
}

/** A currency's ISO 4217 minor-unit exponent and its demo rate. */
export function invoiceCurrency(code: string): { readonly exponent: number; readonly rate: number } {
  const lookup = minorUnitExponentOf(code);
  const rate = INVOICE_RATES.get(code);
  if (lookup.kind === "unknown" || rate === undefined) {
    throw new InvoiceCurrencyError(code);
  }
  return { exponent: lookup.exponent, rate };
}

/** An amount in a currency's minor units as sen, at the demo rate. */
export function toMyrSen(minor: number, code: string): number {
  const { exponent, rate } = invoiceCurrency(code);
  return Math.round((minor / 10 ** exponent) * rate * SEN_PER_RINGGIT);
}

/** Timeline marks per month: nothing, open, falls due, expected to be paid. */
const TIMELINE_NONE = 0;
const TIMELINE_OPEN = 1;
const TIMELINE_DUE = 2;
const TIMELINE_EXPECTED = 3;

/** One invoice. Instants are epoch ms; `amount` and `balance` are minor units of `currency`; `balanceMyr` is sen. */
export const InvoiceRowSchema = z.object({
  id: z.string(),
  customer: z.string(),
  currency: z.enum(["MYR", "SGD", "USD", "JPY", "BHD"]),
  amount: z.int().positive(),
  balance: z.int().min(0),
  balanceMyr: z.int().min(0),
  issuedAt: z.int(),
  dueAt: z.int(),
  expectedPayAt: z.int(),
  expectedDaysLate: z.int(),
  risk: z.enum(["low", "medium", "high"]),
  nextStep: z.enum(["Awaiting payment", "Send reminder", "Call customer", "Agree a plan", "Escalate"]),
  timeline: z.array(z.int().min(TIMELINE_NONE).max(TIMELINE_EXPECTED)).length(12),
});

/** One invoice. */
export type InvoiceRow = z.output<typeof InvoiceRowSchema>;

/** The month (0–11) an instant falls in, clamped to the sample year. */
function monthIndexOf(epochMs: number): number {
  return Math.min(
    11,
    Math.max(
      0,
      SAMPLE_MONTHS.findLastIndex((month): boolean => Date.parse(`${month.firstDay}T00:00:00+08:00`) <= epochMs),
    ),
  );
}

/** The twelve marks: open from issue to payment, the due month, the expected month (which wins). */
function timelineOf(issuedAt: number, dueAt: number, expectedPayAt: number): number[] {
  const issued = monthIndexOf(issuedAt);
  const due = monthIndexOf(dueAt);
  const expected = monthIndexOf(expectedPayAt);
  return SAMPLE_MONTHS.map((_, month): number => {
    if (month === expected) {
      return TIMELINE_EXPECTED;
    }
    if (month === due) {
      return TIMELINE_DUE;
    }
    return month >= issued && month < expected ? TIMELINE_OPEN : TIMELINE_NONE;
  });
}

/** The next step for an invoice, from how late it is expected to be. */
function nextStepOf(daysLate: number, paid: boolean): InvoiceRow["nextStep"] {
  if (paid || daysLate <= 0) {
    return "Awaiting payment";
  }
  if (daysLate <= 14) {
    return "Send reminder";
  }
  if (daysLate <= 30) {
    return "Call customer";
  }
  return daysLate <= 60 ? "Agree a plan" : "Escalate";
}

/** The invoices. */
function generate(random: SampleRandom, size: number): InvoiceRow[] {
  return Array.from({ length: size }, (_, index): InvoiceRow => {
    const currency = random.weighted<InvoiceRow["currency"]>([
      { value: "MYR", weight: 10 },
      { value: "SGD", weight: 4 },
      { value: "USD", weight: 3 },
      { value: "JPY", weight: 2 },
      { value: "BHD", weight: 1 },
    ]);
    const { exponent, rate } = invoiceCurrency(currency);
    // An amount worth RM 500 to RM 80,000, in the invoice's own minor units.
    const amount = Math.max(1, Math.round((random.integer(500, 80_000) / rate) * 10 ** exponent));
    const paidShare = random.weighted<number>([
      { value: 0, weight: 6 },
      { value: 0.5, weight: 2 },
      { value: 1, weight: 1 },
    ]);
    const balance = amount - Math.round(amount * paidShare);
    const issuedAt = instantBetween(random, SAMPLE_WINDOW_START_MS, SAMPLE_AS_OF_MS - 30 * DAY_MS);
    const dueAt = issuedAt + random.pick([14, 30, 45, 60]) * DAY_MS;
    const expectedDaysLate = random.integer(-10, 90);
    const expectedPayAt = dueAt + expectedDaysLate * DAY_MS;
    return {
      id: recordId("INV", index + 1),
      customer: companyName(random),
      currency,
      amount,
      balance,
      balanceMyr: toMyrSen(balance, currency),
      issuedAt,
      dueAt,
      expectedPayAt,
      expectedDaysLate,
      risk: expectedDaysLate > 45 ? "high" : expectedDaysLate > 10 ? "medium" : "low",
      nextStep: nextStepOf(expectedDaysLate, balance === 0),
      timeline: timelineOf(issuedAt, dueAt, expectedPayAt),
    };
  });
}

/** The KPIs, in ringgit: outstanding, overdue at the demo's "as of" moment, at high risk, and the count. */
function kpis(rows: readonly InvoiceRow[]): SampleKpiInput[] {
  const myr = (list: readonly InvoiceRow[]): number => sumMinorUnits(list.map((row): number => row.balanceMyr));
  return [
    {
      id: "outstanding",
      label: "Outstanding",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: myr(rows) },
      source: { columnId: "balanceMyr", aggregation: "sum" },
    },
    {
      id: "overdue",
      label: "Overdue",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: myr(rows.filter((row): boolean => row.balance > 0 && row.dueAt < SAMPLE_AS_OF_MS)), polarity: "lower" },
    },
    {
      id: "highRisk",
      label: "High risk",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: myr(rows.filter((row): boolean => row.risk === "high")), polarity: "lower" },
    },
    {
      id: "invoices",
      label: "Invoices",
      format: { type: "number" },
      value: { current: rows.length },
      source: { columnId: "expectedDaysLate", aggregation: "count" },
    },
  ];
}

/** Scenario 27's dataset. */
export const invoiceManagerDataset = defineSampleDataset<InvoiceRow>({
  scenario: {
    id: "invoice-manager",
    number: "27",
    title: "Invoice Manager",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "records",
  },
  mode: "eager",
  rowSchema: InvoiceRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 120,
  maxSize: 500,
  columns: [
    { id: "id", header: "Invoice", renderer: "text", pin: "left" },
    { id: "customer", header: "Customer", renderer: "text" },
    { id: "nextStep", header: "Next step", renderer: "badge" },
    { id: "currency", header: "Currency", renderer: "badge" },
    { id: "amount", header: "Amount", renderer: "currency", format: { type: "currency", currency: SAMPLE_CURRENCY } },
    { id: "balance", header: "Balance", renderer: "currency", format: { type: "currency", currency: SAMPLE_CURRENCY } },
    {
      id: "balanceMyr",
      header: "Balance (MYR)",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "issuedAt", header: "Issued", renderer: "date", format: { type: "date" } },
    { id: "dueAt", header: "Due", renderer: "date", format: { type: "date" } },
    { id: "expectedPayAt", header: "Expected", renderer: "date", format: { type: "date" } },
    { id: "expectedDaysLate", header: "Days late", renderer: "number", format: { type: "number", signDisplay: "exceptZero" } },
    { id: "risk", header: "Risk", renderer: "status" },
    { id: "timeline", header: "Timeline", renderer: "sparkline", variant: "bars", planned: "strip" },
  ],
  generate,
  kpis,
});
