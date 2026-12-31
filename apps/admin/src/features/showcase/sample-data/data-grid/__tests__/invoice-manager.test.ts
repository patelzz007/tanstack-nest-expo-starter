import { describe, expect, it } from "vite-plus/test";

import {
  INVOICE_RATES,
  InvoiceCurrencyError,
  invoiceCurrency,
  invoiceManagerDataset,
  toMyrSen,
} from "../scenarios/invoice-manager";
import { SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { sumMinorUnits } from "../toolkit/sample-values";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 27, Invoice Manager", () => {
  it("passes every dataset check", () => {
    checkDataset(invoiceManagerDataset);
  });

  it("holds each balance in its own currency's minor units, and converts it to sen at the demo rate", () => {
    expect(invoiceCurrency("JPY")).toEqual({ exponent: 0, rate: 0.03 });
    expect(invoiceCurrency("BHD")).toEqual({ exponent: 3, rate: 11.9 });
    expect(toMyrSen(1000, "BHD")).toBe(1190);
    expect(toMyrSen(10_000, "JPY")).toBe(30_000);
    expect(() => invoiceCurrency("EUR")).toThrow(InvoiceCurrencyError);
    expect(() => invoiceCurrency("ZZZ")).toThrow(InvoiceCurrencyError);
    const rows = invoiceManagerDataset.rows().toArray();
    expect(new Set(rows.map((row): string => row.currency))).toEqual(new Set(INVOICE_RATES.keys()));
    for (const row of rows) {
      expect(row.balance).toBeLessThanOrEqual(row.amount);
      expect(row.balanceMyr).toBe(toMyrSen(row.balance, row.currency));
      expect(row.dueAt).toBeGreaterThan(row.issuedAt);
      expect(row.expectedPayAt).toBe(row.dueAt + row.expectedDaysLate * 86_400_000);
      expect(row.timeline.filter((mark): boolean => mark === 3)).toHaveLength(1);
      if (row.balance === 0) {
        expect(row.nextStep).toBe("Awaiting payment");
      }
    }
    expect(new Set(rows.map((row): string => row.nextStep)).size).toBe(5);
  });

  it("totals in ringgit", () => {
    const rows = invoiceManagerDataset.rows().toArray();
    const kpis = new Map(invoiceManagerDataset.kpis(rows).map((kpi): [string, number] => [kpi.id, kpi.value.current]));
    expect(kpis.get("overdue")).toBe(
      sumMinorUnits(
        rows.filter((row): boolean => row.balance > 0 && row.dueAt < SAMPLE_AS_OF_MS).map((row): number => row.balanceMyr),
      ),
    );
    expect(kpis.get("overdue") ?? 0).toBeLessThanOrEqual(kpis.get("outstanding") ?? 0);
    expect(fingerprintOf(invoiceManagerDataset)).toMatchInlineSnapshot(`"fad4be3b"`);
  });
});
