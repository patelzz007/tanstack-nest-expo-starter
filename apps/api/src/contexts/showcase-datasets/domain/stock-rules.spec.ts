import type { DatasetField } from "./showcase-dataset.js";
import { isProductLineSet, isStockAllocationSet, productLineGuard, stockAllocationGuard } from "./stock-rules.js";

/** A field of a kind, as a dataset file names it. */
function field(name: string, kind: DatasetField["kind"]): DatasetField {
  return {
    name,
    kind,
    nullable: true,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: true,
    options: null,
    groupable: false,
    measure: null,
  };
}

describe("a product line's stock rule", () => {
  it("is a dataset's with a SKU, a number stock and a number price", () => {
    expect(isProductLineSet([field("sku", "text"), field("stock", "number"), field("price", "number")])).toBe(true);
    expect(isProductLineSet([field("sku", "text"), field("stock", "text"), field("price", "number")])).toBe(false);
  });

  it("takes a whole stock of at least 0 and a price of at least 0, or none", () => {
    expect(productLineGuard({ id: "p", stock: 12, price: 9.5 }).size).toBe(0);
    expect(productLineGuard({ id: "p", stock: null, price: null }).size).toBe(0);
    expect(productLineGuard({ id: "p" }).size).toBe(0);
  });

  it("refuses a negative or fractional stock, and a negative price, each on its field", () => {
    expect(productLineGuard({ id: "p", stock: -1, price: -2 })).toEqual(
      new Map([
        ["stock", "Stock is a whole number of at least 0"],
        ["price", "A price can't be negative"],
      ]),
    );
    expect([...productLineGuard({ id: "p", stock: 1.5, price: "x" }).keys()]).toEqual(["stock", "price"]);
  });
});

describe("a stock allocation's rule", () => {
  it("is a dataset's with units on hand, allocated and reserved", () => {
    expect(isStockAllocationSet([field("onHand", "number"), field("allocated", "number"), field("reserved", "number")])).toBe(
      true,
    );
    expect(isStockAllocationSet([field("onHand", "number"), field("allocated", "number")])).toBe(false);
  });

  it("takes commitments that fit on the shelf", () => {
    expect(stockAllocationGuard({ id: "a", onHand: 120, allocated: 84, reserved: 36 }).size).toBe(0);
  });

  it("refuses commitments that promise more than is on hand, saying how many each could be at most", () => {
    expect(stockAllocationGuard({ id: "a", onHand: 120, allocated: 100, reserved: 30 })).toEqual(
      new Map([
        ["allocated", "At most 90 can be allocated here"],
        ["reserved", "At most 20 can be reserved here"],
      ]),
    );
    expect(stockAllocationGuard({ id: "a", onHand: "x", allocated: 1, reserved: 0 }).size).toBe(2);
  });

  it("refuses a commitment that is not a whole number of units, before it weighs the shelf", () => {
    expect(stockAllocationGuard({ id: "a", onHand: 10, allocated: 2.5, reserved: null })).toEqual(
      new Map([["allocated", "Enter a whole number of units"]]),
    );
    expect(stockAllocationGuard({ id: "a", onHand: 10, allocated: 1, reserved: -1 })).toEqual(
      new Map([["reserved", "Enter a whole number of units"]]),
    );
  });
});
