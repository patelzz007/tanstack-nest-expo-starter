// @vitest-environment jsdom
import { ProductLineRowSchema } from "@repo/contracts/showcase";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { DataTableFree31Example, newProductLine, productTitle, validateProductCell } from "../data-table-free-31";
import { expectAccessible, watchFreeExamples } from "./data-table-free-harness";
import { storedApi, storedRows } from "./data-table-scenario-api";

const DATASET = "product-lines";
/** The product lines the API stores, in their stored order. */
const PRODUCT_LINES = storedRows(DATASET, ProductLineRowSchema);

/** Renders the sheet over the API of its stored dataset, inside the preview frame's Suspense boundary, and waits for it. */
async function renderSheet(): Promise<void> {
  render(
    <Suspense fallback={null}>
      <DataTableFree31Example />
    </Suspense>,
    { wrapper: storedApi(DATASET).Providers },
  );
  await screen.findByRole("grid", { name: "Products" });
}

/** The sheet. */
function sheet(): HTMLElement {
  return screen.getByRole("grid", { name: "Products" });
}

/** A cell by its row and column index on the sheet (SKU is column 0, Product 1, Stock 4, Status 6). */
function cell(row: number, column: number): HTMLElement {
  const found = sheet().querySelector<HTMLElement>(`[data-row-index="${String(row)}"][data-column-index="${String(column)}"]`);
  if (found === null) {
    throw new Error(`No cell at row ${String(row)}, column ${String(column)}`);
  }
  return found;
}

/** The text a cell shows. */
function shown(row: number, column: number): string {
  return cell(row, column).textContent ?? "";
}

/** The sheet's status message. */
function status(): string {
  return screen.getAllByRole("status").at(0)?.textContent ?? "";
}

/** Fires a copy on the sheet, as the browser does for Ctrl or Cmd and C, and gives the plain text it put there. */
function copyFromSheet(): string {
  const store = new Map<string, string>();
  const clipboardData = {
    setData: (type: string, value: string): void => {
      store.set(type, value);
    },
    getData: (type: string): string => store.get(type) ?? "",
  };
  fireEvent.copy(sheet(), { clipboardData });
  return store.get("text/plain") ?? "";
}

describe("free example 31, an editable product sheet", () => {
  watchFreeExamples();
  const undo: (() => void)[] = [];
  beforeEach((): void => {
    const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(420);
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
    undo.push((): void => {
      height.mockRestore();
    });
    undo.push((): void => {
      width.mockRestore();
    });
  });
  afterEach((): void => {
    undo.splice(0).forEach((restore): void => {
      restore();
    });
  });

  it("shows the products with their SKUs, and nothing to delete before a cell is picked", async () => {
    await renderSheet();
    expect(shown(0, 0)).toBe(PRODUCT_LINES.at(0)?.sku);
    expect(shown(0, 1)).toBe(PRODUCT_LINES.at(0)?.name);
    expect(shown(0, 5)).toMatch(/^RM/u);
    expect(screen.getByText(/^12 products\./u)).toBeDefined();
    expect(screen.getByRole("button", { name: "Delete product" }).hasAttribute("disabled")).toBe(true);
    await expectAccessible();
  });

  it("edits a cell in place, and undoes it", async () => {
    const user = userEvent.setup();
    await renderSheet();
    await user.click(cell(0, 1));
    await user.keyboard("Renamed lamp{Enter}");
    expect(shown(0, 1)).toBe("Renamed lamp");
    await user.click(cell(0, 1));
    await user.keyboard("{Control>}z{/Control}");
    expect(shown(0, 1)).toBe(PRODUCT_LINES.at(0)?.name);
  });

  it("refuses negative stock, a negative price and an unknown status", async () => {
    const user = userEvent.setup();
    await renderSheet();
    await user.click(cell(0, 4));
    await user.keyboard("-3{Enter}");
    expect(status()).toBe("Stock is a whole number of at least 0");
    await user.keyboard("{Escape}");
    await user.click(cell(0, 6));
    await user.keyboard("Sold{Enter}");
    expect(status()).toBe("Status is Active, Draft, Archived");
    await user.keyboard("{Escape}");
    expect(shown(0, 6)).toBe(PRODUCT_LINES.at(0)?.status);
  });

  it("copies a cell and pastes it into another", async () => {
    const user = userEvent.setup();
    await renderSheet();
    await user.click(cell(0, 2));
    const text = copyFromSheet();
    expect(text.trim()).toBe(PRODUCT_LINES.at(0)?.category);
    await user.click(cell(1, 2));
    await user.paste(text);
    expect(shown(1, 2)).toBe(PRODUCT_LINES.at(0)?.category);
  });

  it("adds a draft product at the end", async () => {
    const user = userEvent.setup();
    await renderSheet();
    await user.click(screen.getByRole("button", { name: "Add product" }));
    expect(screen.getByText(/^13 products\./u)).toBeDefined();
    expect(shown(12, 0)).toBe("NEW-001");
    expect(shown(12, 6)).toBe("Draft");
  });

  it("deletes the active cell's product once confirmed, and keeps it on cancel", async () => {
    const user = userEvent.setup();
    await renderSheet();
    await user.click(cell(1, 1));
    await user.click(screen.getByRole("button", { name: "Delete product" }));
    const dialog = screen.getByRole("alertdialog", { name: "Delete this product?" });
    expect(within(dialog).getByText(new RegExp(`^${PRODUCT_LINES.at(1)?.name ?? "?"} and its cells`, "u"))).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.getByText(/^12 products\./u)).toBeDefined();

    await user.click(cell(1, 1));
    await user.click(screen.getByRole("button", { name: "Delete product" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    expect(screen.getByText(/^11 products\./u)).toBeDefined();
    expect(shown(1, 0)).toBe(PRODUCT_LINES.at(2)?.sku);
  });

  it("checks each column's rule, and lets an empty cell through", () => {
    const base = { sheetId: "data", rowId: "x", text: "" };
    expect(validateProductCell({ ...base, columnId: "stock", value: null })).toEqual({ ok: true });
    expect(validateProductCell({ ...base, columnId: "stock", value: 2.5 }).ok).toBe(false);
    expect(validateProductCell({ ...base, columnId: "price", value: -1 })).toEqual({
      ok: false,
      message: "A price can't be negative",
    });
    expect(validateProductCell({ ...base, columnId: "price", value: 12.5 })).toEqual({ ok: true });
    expect(validateProductCell({ ...base, columnId: "status", value: "Active" })).toEqual({ ok: true });
    expect(newProductLine(12).id).toBe("NEW-012");
    expect(productTitle({ ...newProductLine(1), name: null })).toBe("NEW-001");
    expect(productTitle(undefined)).toBe("This product");
  });
});
