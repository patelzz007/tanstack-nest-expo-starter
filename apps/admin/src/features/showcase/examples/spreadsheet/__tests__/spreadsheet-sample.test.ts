// The budget sample's own rules: reading typed numbers, the validator, and the write port that holds changes until
// Save.
import { gridTransactionCommand, type GridTransactionCommand, type SpreadsheetValidationResult } from "@repo/ui-kit-logic";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  BUDGET_VALIDATOR,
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
