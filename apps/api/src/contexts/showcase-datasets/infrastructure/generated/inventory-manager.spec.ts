import { GENERATED_DATASETS, type GeneratedRow } from "./generated-datasets.js";
import {
  INVENTORY_DEPARTMENTS,
  INVENTORY_MANAGER_DEFAULT_SIZE,
  INVENTORY_MANAGER_ID,
  type InventoryRow,
  inventoryRowAt,
} from "./inventory-manager.js";
import { rowStream, seedOf } from "./sample-random.js";

/** The line at `index`, as the dataset makes it. */
function lineAt(index: number): InventoryRow {
  return inventoryRowAt(rowStream(INVENTORY_MANAGER_ID, index), index);
}

/** The lines from `start` (included) to `end` (excluded). */
function lines(start: number, end: number): InventoryRow[] {
  return Array.from({ length: end - start }, (_, offset): InventoryRow => lineAt(start + offset));
}

/** The lines the admin's checks read: both ends and the middle of the default 10,000. */
const CHECKED: readonly InventoryRow[] = [
  ...lines(0, 250),
  ...lines(INVENTORY_MANAGER_DEFAULT_SIZE / 2, INVENTORY_MANAGER_DEFAULT_SIZE / 2 + 250),
  ...lines(INVENTORY_MANAGER_DEFAULT_SIZE - 250, INVENTORY_MANAGER_DEFAULT_SIZE),
];

/** The dataset's generator. */
function generate(size: number): GeneratedRow[] {
  const generator = GENERATED_DATASETS.get(INVENTORY_MANAGER_ID);
  if (generator === undefined) {
    throw new Error("The inventory manager has no generator.");
  }
  return generator(size);
}

describe("scenario 29, Inventory Manager", () => {
  it("makes the admin showcase's first 100 lines, byte for byte (its pinned fingerprint)", () => {
    const fingerprint = seedOf(JSON.stringify({ rows: generate(100), workbook: null }))
      .toString(16)
      .padStart(8, "0");
    expect(fingerprint).toBe("f5f84043");
  });

  it("makes the admin showcase's first and last lines (as JSON: a line that adjusts nothing holds -0, as the admin's did)", () => {
    expect(Object.is(lineAt(0).adjustments, -0)).toBe(true);
    expect(JSON.stringify(lineAt(0))).toBe(
      JSON.stringify({
        id: "ITM-000001",
        sku: "HW-3197-E",
        name: "Batik cushion, Pack of 6",
        department: "Homeware",
        supplier: "Pexalon Textiles Berhad",
        opening: 1,
        receipts: 13,
        sales: 9,
        adjustments: 0,
        closing: 5,
        monthEndCount: 5,
        countVariance: 0,
        unitCost: 10_726,
        stockValue: 53_630,
        stockFlow: [1, 0, 0, 45, 4, 42, 12, 0, 0, 12, 29, 47],
        reorderPoint: 25,
        reorderQuantity: 60,
        needsReorder: true,
        poValue: 643_560,
        status: "low",
      }),
    );
    expect(JSON.stringify(lineAt(99_999))).toBe(
      '{"id":"ITM-100000","sku":"HW-9838-H","name":"Teak tray, L","department":"Homeware","supplier":"Sovelta Labs Enterprise","opening":287,"receipts":292,"sales":144,"adjustments":0,"closing":435,"monthEndCount":436,"countVariance":1,"unitCost":8141,"stockValue":3549476,"stockFlow":[287,299,337,295,248,257,280,299,319,310,344,311],"reorderPoint":16,"reorderQuantity":120,"needsReorder":false,"poValue":0,"status":"in stock"}',
    );
  });

  it("reads any line on its own, the same however it is reached", () => {
    const rows = generate(INVENTORY_MANAGER_DEFAULT_SIZE);
    for (const index of [0, 5000, 9999]) {
      expect(rows.at(index)).toEqual(lineAt(index));
    }
    expect(lineAt(99_999).id).toBe("ITM-100000");
    expect(new Set(CHECKED.map((row): string => row.id)).size).toBe(CHECKED.length);
  });

  it("balances the stock flow, and drafts POs for the lines at or below their reorder point", () => {
    const codes = new Map(INVENTORY_DEPARTMENTS.map((department): [string, string] => [department.name, department.code]));
    for (const row of CHECKED) {
      expect(row.closing).toBe(row.opening + row.receipts - row.sales + row.adjustments);
      expect(row.countVariance).toBe(row.monthEndCount - row.closing);
      expect(row.stockValue).toBe(row.monthEndCount * row.unitCost);
      expect(row.needsReorder).toBe(row.monthEndCount <= row.reorderPoint);
      expect(row.poValue).toBe(row.needsReorder ? row.reorderQuantity * row.unitCost : 0);
      expect(row.sku).toMatch(/^[A-Z]{2}-\d{4}-[A-Z]$/u);
      expect(row.sku.slice(0, 2)).toBe(codes.get(row.department));
      expect(row.stockFlow).toHaveLength(12);
      expect(row.adjustments <= 0 && row.closing >= 0 && row.monthEndCount >= 0 && row.unitCost > 0).toBe(true);
      expect(Number.isSafeInteger(row.unitCost) && Number.isSafeInteger(row.stockValue)).toBe(true);
    }
    expect(new Set(CHECKED.map((row): string => row.status))).toEqual(new Set(["in stock", "low", "out of stock"]));
  });
});
