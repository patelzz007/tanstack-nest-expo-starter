import { describe, expect, it } from "vite-plus/test";

import {
  BudgetLineRowSchema,
  FOURPLEX_YEARS,
  QuoteLineRowSchema,
  RETAIL_PNL_FORECAST_MONTHS,
  ShowcaseWorkbookSchema,
  StoredLineRowSchema,
} from "../showcase/index.js";

const LINE = { id: "b-3", item: "Design tool seats", category: "Software", quantity: 6, unitPrice: 640 };

describe("the Spreadsheet examples' rows", () => {
  it("read a budget line, one just added without its item or category, and refuse an id without its number or a part quantity", () => {
    expect(BudgetLineRowSchema.parse(LINE)).toEqual(LINE);
    const added = { ...LINE, id: "b-9", item: null, category: null };
    expect(BudgetLineRowSchema.parse(added)).toEqual(added);
    expect(BudgetLineRowSchema.safeParse({ ...LINE, id: "seats" }).success).toBe(false);
    expect(BudgetLineRowSchema.safeParse({ ...LINE, quantity: 1.5 }).success).toBe(false);
  });

  it("read a quote line of figures or formulas", () => {
    const subtotal = { id: "q-5", item: "Subtotal", quantity: "=SUM(B1:B4)", unitPrice: "", total: "=SUM(D1:D4)" };
    expect(QuoteLineRowSchema.parse(subtotal)).toEqual(subtotal);
    expect(QuoteLineRowSchema.parse({ ...subtotal, unitPrice: null })).toEqual({ ...subtotal, unitPrice: null });
    expect(QuoteLineRowSchema.safeParse({ ...subtotal, total: true }).success).toBe(false);
  });

  it("read a line with its stored total, never below zero", () => {
    const stored = { id: "b-1", item: "Laptops", quantity: 4, unitPrice: 5450, total: 21_800 };
    expect(StoredLineRowSchema.parse(stored)).toEqual(stored);
    expect(StoredLineRowSchema.safeParse({ ...stored, total: -1 }).success).toBe(false);
  });
});

describe("a workbook scenario's workbook", () => {
  const sheet = { id: "outlook", name: "Outlook", rowIds: ["sales"], columnIds: ["label", "jan"] };
  const cell = { sheetId: "outlook", rowId: "sales", columnId: "jan" };

  it("reads sheets, inputs, names and checks", () => {
    const workbook = {
      sheets: [sheet],
      cells: [
        { cell, input: { kind: "formula", text: "=1+1" } },
        { cell: { ...cell, columnId: "label" }, input: { kind: "text", value: "Sales" } },
      ],
      names: [{ name: "Sales", sheetId: "outlook", reference: "$B$1" }],
      checks: [{ ...cell, label: "January sales", expected: 2 }],
    };
    expect(ShowcaseWorkbookSchema.parse(workbook)).toEqual(workbook);
  });

  it("refuses a workbook without sheets, and a formula not marked with =", () => {
    expect(ShowcaseWorkbookSchema.safeParse({ sheets: [], cells: [], names: [], checks: [] }).success).toBe(false);
    const unmarked = { sheets: [sheet], cells: [{ cell, input: { kind: "formula", text: "1+1" } }], names: [], checks: [] };
    expect(ShowcaseWorkbookSchema.safeParse(unmarked).success).toBe(false);
  });

  it("names the year and forecast columns the sheets are laid out with", () => {
    expect(FOURPLEX_YEARS.slice(0, 2)).toEqual(["y1", "y2"]);
    expect(RETAIL_PNL_FORECAST_MONTHS).toEqual(["2026-10", "2026-11", "2026-12"]);
  });
});
