import { inventoryAfterWrite, inventoryStatus, isInventorySet, workedOutLine } from "./inventory-recount.js";
import type { DatasetField, DatasetRow } from "./showcase-dataset.js";

/** A field of a kind. */
function field(name: string, kind: DatasetField["kind"]): DatasetField {
  return {
    name,
    kind,
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: false,
    options: null,
    groupable: false,
    measure: null,
  };
}

const NUMBERS = ["opening", "receipts", "sales", "adjustments", "monthEndCount", "unitCost", "reorderPoint", "reorderQuantity"];
const LINE_FIELDS: readonly DatasetField[] = [
  ...NUMBERS.map((name) => field(name, "number")),
  field("closing", "number"),
  field("countVariance", "number"),
  field("stockValue", "number"),
  field("needsReorder", "boolean"),
  field("poValue", "number"),
  field("status", "text"),
];

/** A stock line as stored: 100 opening, 20 received, 70 sold, 2 written off, so 48 closing; counted 45. */
const LINE: DatasetRow = {
  id: "ITM-1",
  opening: 100,
  receipts: 20,
  sales: 70,
  adjustments: -2,
  closing: 48,
  monthEndCount: 45,
  countVariance: -3,
  unitCost: 250,
  stockValue: 11_250,
  reorderPoint: 40,
  reorderQuantity: 24,
  needsReorder: false,
  poValue: 0,
  status: "in stock",
};

describe("a stock line's worked-out figures", () => {
  it("are a dataset's whose inputs are numbers and whose figures are of their kinds", () => {
    expect(isInventorySet(LINE_FIELDS)).toBe(true);
    expect(isInventorySet(LINE_FIELDS.filter((one) => one.name !== "status"))).toBe(false);
    expect(isInventorySet(LINE_FIELDS.map((one) => (one.name === "sales" ? field("sales", "text") : one)))).toBe(false);
  });

  it("follow a recount: the variance, the value, the reorder flag, the order and the status", () => {
    expect(workedOutLine({ ...LINE, monthEndCount: 30 })).toEqual({
      ...LINE,
      monthEndCount: 30,
      countVariance: -18,
      stockValue: 7500,
      needsReorder: true,
      poValue: 6000,
      status: "low",
    });
    expect(workedOutLine({ ...LINE, monthEndCount: 0 })).toMatchObject({ status: "out of stock", needsReorder: true });
    expect(workedOutLine(LINE)).toEqual(LINE);
  });

  it("close the book from the month's movements, and read a missing figure as nought", () => {
    expect(workedOutLine({ ...LINE, sales: 80 })).toMatchObject({ closing: 38, countVariance: 7 });
    expect(workedOutLine({ id: "bare" })).toMatchObject({
      closing: 0,
      stockValue: 0,
      needsReorder: true,
      status: "out of stock",
    });
  });

  it("are worked out again only when an input is written", () => {
    const stale = { ...LINE, monthEndCount: 30 };
    expect(inventoryAfterWrite(stale, new Set(["monthEndCount"]))).toMatchObject({ status: "low" });
    expect(inventoryAfterWrite(stale, new Set(["name"]))).toBe(stale);
  });

  it("name a status by the count against the reorder point", () => {
    expect([inventoryStatus(0, 10), inventoryStatus(10, 10), inventoryStatus(11, 10)]).toEqual([
      "out of stock",
      "low",
      "in stock",
    ]);
  });
});
