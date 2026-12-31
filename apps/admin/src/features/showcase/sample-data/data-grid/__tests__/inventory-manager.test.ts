import { describe, expect, it } from "vite-plus/test";

import { INVENTORY_PO_BUDGET, inventoryManagerDataset } from "../scenarios/inventory-manager";
import { checkDataset, checkedRows, fingerprintOf } from "./dataset-checks";

const CODES = new Map([
  ["Homeware", "HW"],
  ["Kitchen", "KT"],
  ["Pantry", "PN"],
  ["Stationery", "ST"],
  ["Outdoor", "OD"],
]);

describe("scenario 29, Inventory Manager", () => {
  it("passes every dataset check", () => {
    checkDataset(inventoryManagerDataset);
  });

  it("reads any line on demand, the same however it is reached, up to 100,000 lines", () => {
    const rows = inventoryManagerDataset.rows();
    expect(rows.length).toBe(10_000);
    for (const index of [0, 5000, 9999]) {
      expect(rows.at(index)).toEqual(rows.slice(index, index + 1).at(0));
      expect(rows.at(index)).toEqual(inventoryManagerDataset.rows().at(index));
    }
    const large = inventoryManagerDataset.rows({ size: 100_000 });
    expect(large.length).toBe(100_000);
    expect(large.at(99_999)?.id).toBe("ITM-100000");
    expect(large.at(42)).toEqual(rows.at(42));
  });

  it("balances the stock flow, and drafts POs for the lines at or below their reorder point", () => {
    const rows = checkedRows(inventoryManagerDataset);
    for (const row of rows) {
      expect(row.closing).toBe(row.opening + row.receipts - row.sales + row.adjustments);
      expect(row.countVariance).toBe(row.monthEndCount - row.closing);
      expect(row.stockValue).toBe(row.monthEndCount * row.unitCost);
      expect(row.needsReorder).toBe(row.monthEndCount <= row.reorderPoint);
      expect(row.poValue).toBe(row.needsReorder ? row.reorderQuantity * row.unitCost : 0);
      expect(row.sku.slice(0, 2)).toBe(CODES.get(row.department));
    }
    expect(new Set(rows.map((row): string => row.status))).toEqual(new Set(["in stock", "low", "out of stock"]));
    const draft = inventoryManagerDataset.kpis(rows).find((kpi): boolean => kpi.id === "poDraft");
    expect(draft?.value.target).toBe(INVENTORY_PO_BUDGET);
    expect(fingerprintOf(inventoryManagerDataset)).toMatchInlineSnapshot(`"f5f84043"`);
  });
});
