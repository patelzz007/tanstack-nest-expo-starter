import { describe, expect, it } from "vite-plus/test";

import { BudgetLineRowSchema, QuoteLineRowSchema, StoredLineRowSchema } from "../showcase/index.js";

const LINE = { id: "b-3", item: "Design tool seats", category: "Software", quantity: 6, unitPrice: 640 };

describe("the Spreadsheet examples' rows", () => {
  it("read a budget line, and refuse an id without its number or a part quantity", () => {
    expect(BudgetLineRowSchema.parse(LINE)).toEqual(LINE);
    expect(BudgetLineRowSchema.safeParse({ ...LINE, id: "seats" }).success).toBe(false);
    expect(BudgetLineRowSchema.safeParse({ ...LINE, quantity: 1.5 }).success).toBe(false);
  });

  it("read a quote line of figures or formulas", () => {
    const subtotal = { id: "q-5", item: "Subtotal", quantity: "=SUM(B1:B4)", unitPrice: "", total: "=SUM(D1:D4)" };
    expect(QuoteLineRowSchema.parse(subtotal)).toEqual(subtotal);
    expect(QuoteLineRowSchema.safeParse({ ...subtotal, total: true }).success).toBe(false);
  });

  it("read a line with its stored total, never below zero", () => {
    const stored = { id: "b-1", item: "Laptops", quantity: 4, unitPrice: 5450, total: 21_800 };
    expect(StoredLineRowSchema.parse(stored)).toEqual(stored);
    expect(StoredLineRowSchema.safeParse({ ...stored, total: -1 }).success).toBe(false);
  });
});
