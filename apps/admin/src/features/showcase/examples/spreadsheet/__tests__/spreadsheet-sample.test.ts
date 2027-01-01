// The budget sample's own rules: reading typed numbers, the validator, reading a sheet's document back into lines,
// and the write port that holds changes until Save.
import {
  createGridDocument,
  createGridRecordModel,
  gridTransactionCommand,
  type GridTransactionCommand,
  type SpreadsheetValidationResult,
} from "@repo/ui-kit-logic";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  applyBudgetChanges,
  BUDGET_LINES,
  BUDGET_VALIDATOR,
  budgetRowNumber,
  holdSaves,
  parsePrice,
  parseQuantity,
  savesAfter,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-sample";

/** What the validator says about `text` in `columnId`. */
function verdict(columnId: string, text: string): SpreadsheetValidationResult | undefined {
  return BUDGET_VALIDATOR.validate?.({ sheetId: "data", rowId: "b-1", columnId, value: text, text });
}

/** A transaction command that sets one cell. */
function command(id: string): GridTransactionCommand {
  return gridTransactionCommand({
    id,
    origin: "edit",
    commands: [{ type: "set-cells", cells: [{ rowId: "b-1", columnId: "quantity", value: 1 }] }],
  });
}

describe("the budget's readers", () => {
  it("reads a whole quantity and refuses the rest", () => {
    expect(parseQuantity("3")).toBe(3);
    expect(parseQuantity("")).toBeUndefined();
    expect(parseQuantity("1.5")).toBeUndefined();
    expect(parseQuantity("-1")).toBeUndefined();
  });

  it("reads a price with RM and commas, and refuses a negative or no number", () => {
    expect(parsePrice("RM 1,450")).toBe(1450);
    expect(parsePrice("12.5")).toBe(12.5);
    expect(parsePrice("rm")).toBeUndefined();
    expect(parsePrice("-3")).toBeUndefined();
    expect(parsePrice("many")).toBeUndefined();
  });

  it("reads a line's row number from its id", () => {
    expect(BUDGET_LINES.map(budgetRowNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("the budget's validator", () => {
  it("allows an empty cell, any item and good figures", () => {
    expect(verdict("quantity", " ")).toEqual({ ok: true });
    expect(verdict("item", "anything")).toEqual({ ok: true });
    expect(verdict("quantity", "2")).toEqual({ ok: true });
    expect(verdict("unitPrice", "12.5")).toEqual({ ok: true });
  });

  it("refuses a part quantity and a negative price, saying why", () => {
    expect(verdict("quantity", "1.5")).toEqual({ ok: false, message: "Quantity is a whole number, 0 or more." });
    expect(verdict("unitPrice", "-1")).toEqual({ ok: false, message: "Unit price can't be below zero." });
  });
});

describe("applyBudgetChanges", () => {
  const columns = ["item", "category", "quantity", "unitPrice"];

  it("reads each line's cells back, empty cells as blank text and zero", () => {
    const model = createGridRecordModel(columns, [
      { rowId: "b-1", values: [{ columnId: "item", value: "Pens" }] },
      { rowId: "b-2", values: [{ columnId: "quantity", value: 1.5 }] },
    ]);
    const lines = applyBudgetChanges(BUDGET_LINES.slice(0, 3), createGridDocument(model, { mode: "local" }));

    expect(lines.at(0)).toEqual({ id: "b-1", item: "Pens", category: "", quantity: 0, unitPrice: 0 });
    // A quantity the schema refuses keeps the line as it was, and so does a line the sheet does not hold.
    expect(lines.at(1)).toBe(BUDGET_LINES.at(1));
    expect(lines.at(2)).toBe(BUDGET_LINES.at(2));
  });
});

describe("the write ports", () => {
  it("holds changes until every one is saved", async () => {
    const onCount = vi.fn();
    const saves = holdSaves(onCount);
    const first = saves.port.execute(command("t1"), {});
    const second = saves.port.execute(command("t2"), {});
    expect(onCount).toHaveBeenLastCalledWith(2);

    saves.saveAll();

    await expect(first).resolves.toEqual({ kind: "applied", commandId: "t1" });
    await expect(second).resolves.toEqual({ kind: "applied", commandId: "t2" });
    expect(onCount).toHaveBeenLastCalledWith(0);
  });

  it("lands a change after its delay", async () => {
    vi.useFakeTimers();
    const saved = savesAfter(100).execute(command("t1"), {});

    await vi.advanceTimersByTimeAsync(100);

    await expect(saved).resolves.toEqual({ kind: "applied", commandId: "t1" });
    vi.useRealTimers();
  });
});
