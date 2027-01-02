// @vitest-environment jsdom
import type { ShowcaseRow } from "@repo/contracts";
import { ProductLineRowSchema } from "@repo/contracts/showcase";
import { gridApplied, gridConflict, gridRejected } from "@repo/ui-kit-logic";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { RefusedFields, type ShowcaseAnswers } from "../../../../../../test/showcase/fake-showcase-api";
import { liveExamplesApi, type LiveShowcaseApi } from "../../../../../../test/showcase/live-showcase-api";
import {
  DataTableFree31Example,
  newProductValues,
  PRODUCT_LINES_DATASET,
  productRefusal,
  productTitle,
  productWrites,
  validateProductCell,
} from "../data-table-free-31";
import { expectAccessible, watchFreeExamples } from "./data-table-free-harness";
import { storedRows } from "./data-table-scenario-api";

const DATASET = "product-lines";
/** The product lines the API stores, in their stored order. */
const PRODUCT_LINES = storedRows(DATASET, ProductLineRowSchema);

/**
 * Renders the sheet over an API that keeps its writes (or refuses as `rules` say), inside the preview frame's Suspense
 * boundary, and waits for it.
 */
async function renderSheet(rules?: (kept: ShowcaseAnswers) => ShowcaseAnswers): Promise<LiveShowcaseApi> {
  const api = liveExamplesApi({}, rules);
  render(
    <Suspense fallback={null}>
      <DataTableFree31Example />
    </Suspense>,
    { wrapper: api.Providers },
  );
  await screen.findByRole("grid", { name: "Products" });
  return api;
}

/** The stored line `rowId` as the API holds it now. */
function lineOn(api: LiveShowcaseApi, rowId: string | undefined): ShowcaseRow | undefined {
  return api.rows(DATASET).find((row) => row["id"] === rowId);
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

  it("saves an edit to the API, and undoes it there too", async () => {
    const user = userEvent.setup();
    const api = await renderSheet();
    const first = PRODUCT_LINES.at(0);
    await user.click(cell(0, 1));
    await user.keyboard("Renamed lamp{Enter}");
    expect(shown(0, 1)).toMatch(/^Renamed lamp/u);
    await waitFor((): void => {
      expect(lineOn(api, first?.id)?.["name"]).toBe("Renamed lamp");
    });
    await user.click(cell(0, 1));
    await user.keyboard("{Control>}z{/Control}");
    await waitFor((): void => {
      expect(lineOn(api, first?.id)?.["name"]).toBe(first?.name);
    });
    expect(shown(0, 1)).toBe(first?.name);
  });

  it("rolls a cell back and says why when the API refuses its value", async () => {
    const user = userEvent.setup();
    await renderSheet((kept: ShowcaseAnswers): ShowcaseAnswers => ({
      ...kept,
      change: () => new RefusedFields({ stock: "Stock is a whole number of at least 0" }),
    }));
    await user.click(cell(0, 4));
    await user.keyboard("7{Enter}");
    await waitFor((): void => {
      expect(shown(0, 4)).toBe(`${String(PRODUCT_LINES.at(0)?.stock)}Not saved`);
    });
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

  it("copies a cell, pastes it into another and saves the pasted cell", async () => {
    const user = userEvent.setup();
    const api = await renderSheet();
    await user.click(cell(0, 2));
    const text = copyFromSheet();
    expect(text.trim()).toBe(PRODUCT_LINES.at(0)?.category);
    await user.click(cell(1, 2));
    await user.paste(text);
    await waitFor((): void => {
      expect(lineOn(api, PRODUCT_LINES.at(1)?.id)?.["category"]).toBe(PRODUCT_LINES.at(0)?.category);
    });
  });

  it("asks the API for a draft product, which the sheet reads back", async () => {
    const user = userEvent.setup();
    const api = await renderSheet();
    await user.click(screen.getByRole("button", { name: "Add product" }));
    expect(await screen.findByText(/^13 products\./u)).toBeDefined();
    expect(api.rows(DATASET).at(-1)).toMatchObject({ sku: "NEW-001", status: "Draft", stock: 0 });
  });

  it("deletes the active cell's product once confirmed, and keeps it on cancel", async () => {
    const user = userEvent.setup();
    await renderSheet();
    await user.click(cell(1, 1));
    await user.click(screen.getByRole("button", { name: "Delete product" }));
    const dialog = screen.getByRole("alertdialog", { name: "Delete this product?" });
    expect(within(dialog).getByText(new RegExp(`^${PRODUCT_LINES.at(1)?.name ?? "?"} is removed`, "u"))).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.getByText(/^12 products\./u)).toBeDefined();

    await user.click(cell(1, 1));
    await user.click(screen.getByRole("button", { name: "Delete product" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText(/^11 products\./u)).toBeDefined();
    await waitFor((): void => {
      expect(shown(1, 0)).toBe(PRODUCT_LINES.at(2)?.sku);
    });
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
    expect(newProductValues(12).sku).toBe("NEW-012");
    expect(productTitle({ ...newProductValues(1), id: "x", name: null })).toBe("NEW-001");
    expect(productTitle(undefined)).toBe("This product");
  });

  it("asks the API to add or remove a line, and says why a button's command did not land", () => {
    expect(productWrites({ type: "delete-product", commandId: "d-1", rowId: "PRD-0002" })).toEqual([
      { kind: "remove", datasetId: PRODUCT_LINES_DATASET, rowId: "PRD-0002", version: null },
    ]);
    expect(productRefusal("Add product", gridApplied("a-1"))).toBeNull();
    expect(productRefusal("Add product", gridRejected("a-1", "The row is not valid"))).toBe(
      "Add product was refused: The row is not valid",
    );
    expect(productRefusal("Delete product", gridConflict("d-1", []))).toBe(
      "Delete product was refused: the line changed. Try again.",
    );
  });

  it("shows a refused button's reason above the sheet", async () => {
    const user = userEvent.setup();
    await renderSheet((kept: ShowcaseAnswers): ShowcaseAnswers => ({ ...kept, add: () => "VALIDATION_FAILED" }));
    await user.click(screen.getByRole("button", { name: "Add product" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Add product was refused: The row is not valid");
  });
});
