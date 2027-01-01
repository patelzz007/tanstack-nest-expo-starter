// @vitest-environment jsdom
// Extra scenario E3, Product catalogue: products open to show their variants; a variant's stock saved from the side
// sheet changes its product's stock too; the form shows why a price or a stock cannot be saved; a product with
// variants has no stock field; Cancel changes nothing. The pure parts: the tree builder, the edit handler and the
// draft checks, rule by rule.
import { textImportParser } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  applyCatalogueEdit,
  catalogueAfterImport,
  catalogueEditsOf,
  catalogueTreeOf,
  CatalogueSheetForm,
  DataTableExtraE03Example,
  ownsStock,
  ProductCatalogueTable,
  ringgitText,
  supplierSheetCommitter,
} from "@/features/showcase/examples/data-table/data-table-extra-e03";
import { productCatalogueDataset, type CatalogueRow } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const AT = 1_790_000_000_000;

/** A row of the small catalogue the tests edit. */
function rowOf(fields: Partial<CatalogueRow> & Pick<CatalogueRow, "id" | "parentId">): CatalogueRow {
  return {
    depth: fields.parentId === null ? 0 : 1,
    sku: `SKU-${fields.id}`,
    name: `Item ${fields.id}`,
    category: "Kitchen",
    colour: null,
    size: null,
    price: 1000,
    stock: 0,
    status: "active",
    updatedAt: AT - 86_400_000,
    ...fields,
  };
}

/** A product with two variants, then a product with none. */
const SMALL: readonly CatalogueRow[] = [
  rowOf({ id: "P1", parentId: null, name: "Pandan Kettle", price: 2000, stock: 15 }),
  rowOf({ id: "P1-1", parentId: "P1", name: "Pandan Kettle, Teal, S", price: 2000, stock: 10 }),
  rowOf({ id: "P1-2", parentId: "P1", name: "Pandan Kettle, Sand, M", price: 2500, stock: 5 }),
  rowOf({ id: "P2", parentId: null, name: "Teak Tray", price: 3000, stock: 7 }),
];

/** The text of a row's cell. */
function cellText(rowId: string, columnId: string): string {
  return document.querySelector(`tr[data-row-id="${rowId}"] td[data-column-id="${columnId}"]`)?.textContent ?? "";
}

/** Whether a row is on screen. */
function shown(rowId: string): boolean {
  return document.querySelector(`tr[data-row-id="${rowId}"]`) !== null;
}

/** Types `value` into the number field labelled `label`, as a person would, and leaves it. */
function typeNumber(label: string, value: string): void {
  const input = screen.getByLabelText(label);
  act((): void => {
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  });
}

/** Opens the side sheet of the row named `name`. */
function openSheet(name: string): HTMLElement {
  act((): void => {
    fireEvent.click(screen.getByRole("button", { name: `Open ${name}` }));
  });
  return screen.getByRole("dialog");
}

afterEach((): void => {
  cleanup();
});

describe("E3 product catalogue", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("shows the sample products, which open to show their variants", async () => {
    render(<DataTableExtraE03Example />, { wrapper: UiKitTestProviders });
    const rows = productCatalogueDataset.rows().toArray();
    const product = rows.find((row) => row.parentId === null && !ownsStock(row, rows));
    const variant = rows.find((row) => row.parentId === product?.id);
    expect(shown(product?.id ?? "")).toBe(true);
    expect(shown(variant?.id ?? "")).toBe(false);
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: `Expand ${product?.name ?? ""}, ${product?.sku ?? ""}` }));
    });
    expect(shown(variant?.id ?? "")).toBe(true);
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("saves a variant's stock from the side sheet, and its product's stock follows", () => {
    render(<ProductCatalogueTable initialRows={SMALL} />, { wrapper: UiKitTestProviders });
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "Expand Pandan Kettle, SKU-P1" }));
    });
    const sheet = openSheet("Pandan Kettle, Teal, S, SKU-P1-1");
    expect(sheet.textContent).toContain("at least the product's");
    typeNumber("Stock (units)", "30");
    act((): void => {
      fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cellText("P1-1", "stock")).toBe("30");
    expect(cellText("P1", "stock")).toBe("35");
    expect(errors).not.toHaveBeenCalled();
  });

  it("imports a supplier's sheet: a sound line is applied, and a line that breaks a rule is listed with why", async () => {
    const user = userEvent.setup();
    render(<ProductCatalogueTable initialRows={SMALL} importParsers={[textImportParser()]} />, { wrapper: UiKitTestProviders });
    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog", { name: "Import records" });
    const sheet = "SKU,Price,Stock\nSKU-P1-2,,9\nSKU-P1-1,15.00,\n";
    await user.upload(within(dialog).getByLabelText("File to import"), new File([sheet], "supplier.csv", { type: "text/csv" }));
    await user.click(await within(dialog).findByRole("button", { name: /^Import 2 rows/u }));
    expect(await within(dialog).findByText(/A variant costs at least its product/u)).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor((): void => expect(cellText("P1", "stock")).toBe("19"));
  });

  it("says why a price or a stock cannot be saved, and keeps the sheet open", () => {
    render(<ProductCatalogueTable initialRows={SMALL} />, { wrapper: UiKitTestProviders });
    const sheet = openSheet("Teak Tray, SKU-P2");
    expect(sheet.textContent).toContain("In ringgit, to the sen.");
    typeNumber("Price (RM)", "12.345");
    typeNumber("Stock (units)", "");
    act((): void => {
      fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    });
    expect(sheet.textContent).toContain("Use at most 2 decimal places");
    expect(sheet.textContent).toContain("Enter the stock.");
    expect(screen.getByLabelText("Price (RM)").getAttribute("aria-describedby")).toBeTruthy();
    typeNumber("Price (RM)", "45.5");
    typeNumber("Stock (units)", "3");
    act((): void => {
      fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cellText("P2", "price")).toBe(ringgitText(4550));
    expect(errors).not.toHaveBeenCalled();
  });

  it("gives a product with variants no stock field, and Cancel changes nothing", () => {
    render(<ProductCatalogueTable initialRows={SMALL} />, { wrapper: UiKitTestProviders });
    const sheet = openSheet("Pandan Kettle, SKU-P1");
    expect(sheet.textContent).toContain("the sum of its 2 variants");
    expect(sheet.textContent).toContain("no more than its cheapest variant");
    expect(screen.queryByLabelText("Stock (units)")).toBeNull();
    typeNumber("Price (RM)", "99");
    act((): void => {
      fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cellText("P1", "price")).toBe(ringgitText(2000));
    expect(errors).not.toHaveBeenCalled();
  });

  it("says so when the form's row is gone", () => {
    render(<CatalogueSheetForm rowId="P9" close={vi.fn()} />, { wrapper: UiKitTestProviders });
    expect(screen.getByText("This row is no longer in the catalogue.")).toBeTruthy();
  });
});

describe("E3's catalogue tree", () => {
  it("puts each product's variants under it, and keeps a variant without its product at the top", () => {
    const tree = catalogueTreeOf([...SMALL, rowOf({ id: "P7-1", parentId: "P7" })]);
    expect(tree.map((entry) => entry.id)).toEqual(["P1", "P2", "P7-1"]);
    expect(tree.at(0)?.variants.map((entry) => entry.id)).toEqual(["P1-1", "P1-2"]);
    expect(tree.at(1)?.variants).toEqual([]);
  });
});

describe("E3's edit handler", () => {
  it("checks a supplier's lines in order with the form's rules, keeping a blank price or stock", () => {
    const { rows, refused } = catalogueAfterImport(
      SMALL,
      [
        { sourceRow: 2, record: { sku: "SKU-P2", price: 31.5, stock: null } },
        { sourceRow: 3, record: { sku: "SKU-P1-1", price: null, stock: -1 } },
        { sourceRow: 4, record: { sku: "NOPE", price: 1, stock: 1 } },
        { sourceRow: 5, record: { sku: "SKU-P1-2", price: null, stock: 0 } },
      ],
      AT,
    );
    expect(rows.find((row) => row.id === "P2")).toMatchObject({ price: 3150, stock: 7, updatedAt: AT });
    expect(rows.find((row) => row.id === "P1")?.stock).toBe(10);
    expect(refused).toEqual([
      { sourceRow: 3, message: "Stock cannot be below 0." },
      { sourceRow: 4, message: "No product or variant has the SKU NOPE." },
    ]);
  });

  it("commits a supplier's sheet to the catalogue as it is then, and answers the refused lines", async () => {
    const applied: (readonly CatalogueRow[])[] = [];
    const committer = supplierSheetCommitter(
      () => SMALL,
      (rows) => {
        applied.push(rows);
      },
      () => AT,
    );
    const outcome = await committer.commit({
      mode: "partial",
      records: [{ sourceRow: 2, record: { sku: "X", price: 1, stock: null } }],
    });
    expect(outcome).toEqual({ kind: "committed", rejected: [{ sourceRow: 2, message: "No product or variant has the SKU X." }] });
    expect(applied).toEqual([SMALL]);
  });

  it("sets a price, marking the row updated", () => {
    const next = applyCatalogueEdit(SMALL, { type: "catalogue.set-price", id: "P2", price: 3100, at: AT });
    expect(next.find((row) => row.id === "P2")).toMatchObject({ price: 3100, updatedAt: AT });
  });

  it("sets a variant's stock and sums its product's again", () => {
    const next = applyCatalogueEdit(SMALL, { type: "catalogue.set-stock", id: "P1-2", stock: 0, at: AT });
    expect(next.find((row) => row.id === "P1")?.stock).toBe(10);
    // A row nothing touched stays the same object.
    expect(next.find((row) => row.id === "P2")).toBe(SMALL.at(3));
  });
});

describe("E3's draft checks", () => {
  it("turns a sound draft into edits, and an unchanged one into none", () => {
    expect(catalogueEditsOf(SMALL, "P2", { price: 31, stock: 8 }, AT)).toEqual({
      ok: true,
      edits: [
        { type: "catalogue.set-price", id: "P2", price: 3100, at: AT },
        { type: "catalogue.set-stock", id: "P2", stock: 8, at: AT },
      ],
    });
    expect(catalogueEditsOf(SMALL, "P1", { price: 20, stock: null }, AT)).toEqual({ ok: true, edits: [] });
  });

  it.each([
    ["P9", { price: 1, stock: 1 }, { price: "This row is no longer in the catalogue." }],
    ["P2", { price: null, stock: 1 }, { price: "Enter a price." }],
    ["P2", { price: -1, stock: 1 }, { price: "A price cannot be below RM 0.00." }],
    ["P2", { price: 30, stock: 1.5 }, { stock: "Stock is a whole number of units." }],
    ["P2", { price: 30, stock: -1 }, { stock: "Stock cannot be below 0." }],
  ])("refuses the draft of %s %o", (id, draft, expected) => {
    expect(catalogueEditsOf(SMALL, id, draft, AT)).toEqual({ ok: false, errors: expected });
  });

  it("keeps a variant at or above its product's price, and a product at or below its cheapest variant", () => {
    expect(catalogueEditsOf(SMALL, "P1-1", { price: 19.99, stock: 10 }, AT)).toEqual({
      ok: false,
      errors: { price: `A variant costs at least its product: ${ringgitText(2000)} or more.` },
    });
    expect(catalogueEditsOf(SMALL, "P1", { price: 20.01, stock: null }, AT)).toEqual({
      ok: false,
      errors: { price: `A product costs no more than its cheapest variant: ${ringgitText(2000)} or less.` },
    });
  });
});
