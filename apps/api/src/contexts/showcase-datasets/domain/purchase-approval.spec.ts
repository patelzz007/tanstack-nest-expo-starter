import { APPROVAL_LIMIT, isPurchaseLineSet, purchaseApproval } from "./purchase-approval.js";
import { type DatasetField, type DatasetFieldKind, ShowcaseDataset } from "./showcase-dataset.js";

/** An editable field of a kind. */
function field(name: string, kind: DatasetFieldKind): DatasetField {
  return {
    name,
    kind,
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: true,
    options: null,
    groupable: false,
    measure: null,
  };
}

const LINE_FIELDS = [field("id", "text"), field("supplier", "text"), field("quantity", "number"), field("unitPrice", "number")];

/** Two lines under the approval rule. */
function lines(): ShowcaseDataset {
  return new ShowcaseDataset({
    id: "purchase-order-lines",
    rowId: "id",
    fields: LINE_FIELDS,
    rows: [
      { id: "PO-1001", supplier: "acme", quantity: 120, unitPrice: 1850 },
      { id: "PO-1002", supplier: "globex", quantity: 40, unitPrice: 32000 },
    ],
    guard: purchaseApproval,
  });
}

const REFUSAL = new Map([["quantity", "More than 500 units needs a manager's approval"]]);

describe("the approval rule of purchase order lines", () => {
  it("knows a set of lines by its quantity, unit price and supplier", () => {
    expect(isPurchaseLineSet(LINE_FIELDS)).toBe(true);
    expect(isPurchaseLineSet(LINE_FIELDS.filter((each) => each.name !== "supplier"))).toBe(false);
    expect(isPurchaseLineSet([field("quantity", "text"), field("unitPrice", "number"), field("supplier", "text")])).toBe(false);
  });

  it("writes a line of up to the limit, and refuses one past it, on its quantity", () => {
    const dataset = lines();

    expect(dataset.change("PO-1001", new Map([["quantity", APPROVAL_LIMIT]]), null)).toEqual({ kind: "applied", version: 2 });
    expect(dataset.change("PO-1001", new Map([["quantity", APPROVAL_LIMIT + 1]]), null)).toEqual({
      kind: "rejected",
      issues: REFUSAL,
    });
    expect(dataset.rows().at(0)?.["quantity"]).toBe(APPROVAL_LIMIT);
    expect(purchaseApproval({ id: "PO-9", quantity: null }).size).toBe(0);
  });

  it("refuses an added or copied line past the limit, and keeps the rows as they were", () => {
    const dataset = lines();

    expect(
      dataset.add(
        new Map<string, string | number>([
          ["supplier", "acme"],
          ["quantity", 900],
          ["unitPrice", 100],
        ]),
      ),
    ).toEqual({
      kind: "rejected",
      issues: REFUSAL,
    });
    expect(dataset.copy("PO-1002", new Map([["quantity", 501]]))).toEqual({ kind: "rejected", issues: REFUSAL });
    expect(dataset.copy("PO-1002", new Map())).toMatchObject({ kind: "applied", rowId: "PO-1003" });
    expect(dataset.rows()).toHaveLength(3);
  });
});
