import { describe, expect, it } from "vite-plus/test";

import { createFormulaEngine } from "../engine";
import { formulaSheetFromRecords } from "../records";

interface Order {
  readonly id: string;
  readonly item: string | null;
  readonly quantity: number;
  readonly paid: boolean;
  readonly note?: string;
  readonly total: string;
}

const ORDERS: Order[] = [
  { id: "o-1", item: "=HACK()", quantity: 2, paid: true, total: "=B1*10" },
  { id: "o-2", item: null, quantity: 3, paid: false, note: "late", total: "=B2*10" },
];

describe("formulaSheetFromRecords", () => {
  it("lays typed records out as rows and fields as cells, with formulas only in a formula column", () => {
    const { sheet, cells } = formulaSheetFromRecords({ id: "orders", name: "Orders" }, ORDERS, (order) => order.id, [
      { id: "item", read: (order) => order.item },
      { id: "quantity", read: (order) => order.quantity },
      { id: "paid", read: (order) => order.paid },
      { id: "note", read: (order) => order.note },
      { id: "total", read: (order) => order.total, formulas: true },
    ]);
    expect(sheet).toEqual({
      id: "orders",
      name: "Orders",
      rowIds: ["o-1", "o-2"],
      columnIds: ["item", "quantity", "paid", "note", "total"],
    });
    expect(cells.slice(0, 5).map((edit) => edit.input)).toEqual([
      { kind: "text", value: "=HACK()" },
      { kind: "number", value: 2 },
      { kind: "boolean", value: true },
      { kind: "empty" },
      { kind: "formula", text: "=B1*10" },
    ]);
    expect(cells.at(5)?.input).toEqual({ kind: "empty" });
    expect(cells.at(8)?.input).toEqual({ kind: "text", value: "late" });

    const engine = createFormulaEngine({ sheets: [sheet], cells });
    expect(engine.displayTextOf({ sheetId: "orders", rowId: "o-2", columnId: "total" })).toBe("30");
    expect(engine.displayTextOf({ sheetId: "orders", rowId: "o-1", columnId: "item" })).toBe("=HACK()");
  });

  it("keeps text that starts with = as text in a formula column when it is not", () => {
    const { cells } = formulaSheetFromRecords({ id: "s", name: "S" }, [{ id: "r", value: "plain" }], (row) => row.id, [
      { id: "value", read: (row) => row.value, formulas: true },
    ]);
    expect(cells.at(0)?.input).toEqual({ kind: "text", value: "plain" });
  });
});
