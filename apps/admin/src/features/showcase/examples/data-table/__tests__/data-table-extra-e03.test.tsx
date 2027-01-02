// @vitest-environment jsdom
// Extra scenario E3, Product catalogue, over the API: products open to show their variants (the API gives each page's
// variants); a variant's stock saved from the side sheet sends its product's new stock too; the form shows why a price
// or a stock cannot be saved, and what the API refused; a product with variants has no stock field; Cancel changes
// nothing; a supplier's sheet is checked against the rows the API finds by SKU. The pure parts: the tree, the reads it
// asks for, the edit handler and the draft checks, rule by rule.
import type { GridFilterGroup, GridPage, GridQuery, ShowcaseRow } from "@repo/contracts";
import { type CatalogueRow, CatalogueRowSchema } from "@repo/contracts/showcase";
import { textImportParser, type GridCommandResult, type GridLoadError, type GridResult } from "@repo/ui-kit-logic";
import type { GridQueryPort } from "@repo/ui/components/data-table";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type { ShowcaseRowChangeInput } from "@/features/showcase/application/showcase-dataset-source";
import {
  applyCatalogueEdit,
  CATALOGUE_DATASET,
  catalogueAfterImport,
  catalogueChanges,
  catalogueEditsOf,
  catalogueServer,
  catalogueTreeOf,
  catalogueTreeSource,
  CatalogueSheetForm,
  DataTableExtraE03Example,
  familyOf,
  ownsStock,
  productsQuery,
  variantsQuery,
  ringgitText,
  supplierSheetCommitter,
  type CatalogueServer,
  type ProductCatalogueProps,
} from "@/features/showcase/examples/data-table/data-table-extra-e03";

import { UiKitTestProviders } from "../../../../../../test/showcase/providers";
import { type ServedDataset, servedDataset, storedRows } from "./data-table-extra-fixtures";
import { pageOf } from "./data-table-free-fixtures";
import { expectAccessible, type RenderedFree, renderServed, watchFreeExamples } from "./data-table-free-harness";

const AT = 1_790_000_000_000;
const TABLE = "Product catalogue";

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

/** The rows as the wire carries them. */
function wire(rows: readonly CatalogueRow[]): ShowcaseRow[] {
  return rows.map((row): ShowcaseRow => ({ ...row }));
}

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

/** Clicks `button` in `sheet`. */
function press(sheet: HTMLElement, button: string): void {
  act((): void => {
    fireEvent.click(within(sheet).getByRole("button", { name: button }));
  });
}

/** Renders E3 over `api`. */
async function renderE3(api: ServedDataset, props: ProductCatalogueProps = {}): Promise<RenderedFree> {
  return renderServed((): React.JSX.Element => <DataTableExtraE03Example {...props} />, TABLE, api.answer, api.answers);
}

/** A read port over `rows` that answers pages, peeks only what `held` says it holds, and preloads into `held`. */
function portOver(rows: readonly CatalogueRow[], held: Set<string>): GridQueryPort<CatalogueRow> {
  const answer = (query: GridQuery): GridPage<CatalogueRow> => {
    const page = pageOf(wire(rows), query);
    return { ...page, rows: page.rows.map((row) => CatalogueRowSchema.parse(row)) };
  };
  const pages = new Map<string, GridPage<CatalogueRow>>();
  const keyOf = (query: GridQuery): string => JSON.stringify(query);
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    load: (query): Promise<GridResult<GridPage<CatalogueRow>, GridLoadError>> =>
      Promise.resolve({ ok: true, value: answer(query) }),
    peek: (query): GridPage<CatalogueRow> | null => {
      if (!held.has(keyOf(query))) return null;
      const page = pages.get(keyOf(query)) ?? answer(query);
      pages.set(keyOf(query), page);
      return page;
    },
    preload: (query): PromiseLike<void> | null => {
      if (held.has(keyOf(query))) return null;
      held.add(keyOf(query));
      return Promise.resolve();
    },
  };
}

const FIRST_PAGE: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
  grouping: [],
};

afterEach((): void => {
  cleanup();
});

describe("E3 product catalogue", () => {
  watchFreeExamples();

  it("shows the stored products, which open to show their variants", async () => {
    const stored = storedRows(CATALOGUE_DATASET, CatalogueRowSchema);
    const { asked } = await renderE3(servedDataset(CATALOGUE_DATASET));
    const product = stored.find((row) => row.parentId === null && !ownsStock(row, stored));
    const variant = stored.find((row) => row.parentId === product?.id);
    expect(shown(product?.id ?? "")).toBe(true);
    expect(shown(variant?.id ?? "")).toBe(false);
    expect(asked.at(0)?.query.filter).toEqual(productsQuery(FIRST_PAGE).filter);
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: `Expand ${product?.name ?? ""}, ${product?.sku ?? ""}` }));
    });
    expect(shown(variant?.id ?? "")).toBe(true);
    await expectAccessible();
  });

  it("saves a variant's stock from the side sheet, and sends its product's new stock too", async () => {
    const api = servedDataset(CATALOGUE_DATASET, wire(SMALL));
    const { changes } = await renderE3(api);
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "Expand Pandan Kettle, SKU-P1" }));
    });
    const sheet = openSheet("Pandan Kettle, Teal, S, SKU-P1-1");
    expect(sheet.textContent).toContain("at least the product's");
    typeNumber("Stock (units)", "30");
    press(sheet, "Save");
    await waitFor((): void => expect(screen.queryByRole("dialog")).toBeNull());
    expect(changes.map(({ rowId, change }) => [rowId, change.changes])).toEqual([
      ["P1-1", { stock: 30 }],
      ["P1", { stock: 35 }],
    ]);
    await waitFor((): void => {
      expect(cellText("P1-1", "stock")).toBe("30");
      expect(cellText("P1", "stock")).toBe("35");
    });
  });

  it("imports a supplier's sheet: a sound line is sent, and a line that breaks a rule is listed with why", async () => {
    const user = userEvent.setup();
    const { changes } = await renderE3(servedDataset(CATALOGUE_DATASET, wire(SMALL)), { importParsers: [textImportParser()] });
    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog", { name: "Import records" });
    const sheet = "SKU,Price,Stock\nSKU-P1-2,,9\nSKU-P1-1,15.00,\n";
    await user.upload(within(dialog).getByLabelText("File to import"), new File([sheet], "supplier.csv", { type: "text/csv" }));
    await user.click(await within(dialog).findByRole("button", { name: /^Import 2 rows/u }));
    expect(await within(dialog).findByText(/A variant costs at least its product/u)).toBeTruthy();
    expect(changes.map(({ rowId }) => rowId).toSorted()).toEqual(["P1", "P1-2"]);
    await user.keyboard("{Escape}");
    await waitFor((): void => expect(cellText("P1", "stock")).toBe("19"));
  });

  it("says why a price or a stock cannot be saved, keeps the sheet open, then saves a sound one", async () => {
    const { changes } = await renderE3(servedDataset(CATALOGUE_DATASET, wire(SMALL)));
    const sheet = openSheet("Teak Tray, SKU-P2");
    expect(sheet.textContent).toContain("In ringgit, to the sen.");
    typeNumber("Price (RM)", "12.345");
    typeNumber("Stock (units)", "");
    press(sheet, "Save");
    expect(sheet.textContent).toContain("Use at most 2 decimal places");
    expect(sheet.textContent).toContain("Enter the stock.");
    expect(screen.getByLabelText("Price (RM)").getAttribute("aria-describedby")).toBeTruthy();
    typeNumber("Price (RM)", "45.5");
    typeNumber("Stock (units)", "3");
    press(sheet, "Save");
    await waitFor((): void => expect(screen.queryByRole("dialog")).toBeNull());
    expect(changes.at(0)?.change.changes).toEqual({ price: 4550, stock: 3 });
    await waitFor((): void => expect(cellText("P2", "price")).toBe(ringgitText(4550)));
  });

  it("shows what the API refused, and keeps the sheet open", async () => {
    await renderE3(servedDataset(CATALOGUE_DATASET, wire(SMALL), () => "VALIDATION_FAILED"));
    const sheet = openSheet("Teak Tray, SKU-P2");
    typeNumber("Price (RM)", "40");
    press(sheet, "Save");
    expect(await within(sheet).findByText("The catalogue did not take the change. Try again.")).toBeTruthy();
  });

  it("gives a product with variants no stock field, closes an unchanged save, and Cancel changes nothing", async () => {
    const { changes } = await renderE3(servedDataset(CATALOGUE_DATASET, wire(SMALL)));
    const sheet = openSheet("Pandan Kettle, SKU-P1");
    expect(sheet.textContent).toContain("the sum of its 2 variants");
    expect(sheet.textContent).toContain("no more than its cheapest variant");
    expect(screen.queryByLabelText("Stock (units)")).toBeNull();
    press(sheet, "Save");
    await waitFor((): void => expect(screen.queryByRole("dialog")).toBeNull());
    const again = openSheet("Pandan Kettle, SKU-P1");
    typeNumber("Price (RM)", "99");
    press(again, "Cancel");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cellText("P1", "price")).toBe(ringgitText(2000));
    expect(changes).toEqual([]);
  });

  it("says so when the form has no row, or no catalogue to save to", () => {
    render(<CatalogueSheetForm family={null} close={vi.fn()} />, { wrapper: UiKitTestProviders });
    expect(screen.getByText("This row is no longer in the catalogue.")).toBeTruthy();
    expect(familyOf({ id: "not an entry" })).toBeNull();
  });
});

describe("E3's catalogue tree", () => {
  it("puts each product's variants under it, each variant with its product", () => {
    const [product1, , , product2] = SMALL;
    const tree = catalogueTreeOf(
      SMALL.filter((row) => row.parentId === null),
      SMALL.filter((row) => row.parentId !== null),
    );
    expect(tree.map((entry) => entry.id)).toEqual(["P1", "P2"]);
    expect(tree.at(0)?.variants.map((entry) => [entry.id, entry.product?.id])).toEqual([
      ["P1-1", "P1"],
      ["P1-2", "P1"],
    ]);
    expect(tree.at(1)?.variants).toEqual([]);
    expect(familyOf(tree.at(0)?.variants.at(0))).toMatchObject({ row: { id: "P1-1" }, product: product1, variants: [] });
    expect(familyOf(tree.at(0)?.variants.at(0))?.siblings.map((row) => row.id)).toEqual(["P1-1", "P1-2"]);
    expect(familyOf(tree.at(1))).toMatchObject({ row: product2, product: null });
  });

  it("asks for the products of a page, adding the table's own filter to it", () => {
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "status", operator: "eq", value: "active" }],
    };
    expect(productsQuery({ ...FIRST_PAGE, filter }).filter?.children).toEqual([
      { kind: "condition", field: "depth", operator: "eq", value: 0 },
      filter,
    ]);
  });

  it("loads a page of products, then their variants, and gives an empty page without asking for variants", async () => {
    const tree = catalogueTreeSource(portOver(SMALL, new Set()));
    const page = await tree.load(FIRST_PAGE, {});
    expect(page.ok && page.value.rows.map((entry) => [entry.id, entry.variants.length])).toEqual([
      ["P1", 2],
      ["P2", 0],
    ]);
    const none = await catalogueTreeSource(portOver([], new Set())).load(FIRST_PAGE, {});
    expect(none.ok && none.value.rows).toEqual([]);
  });

  it("passes a refused read on, for the products or for their variants", async () => {
    const refused: GridResult<GridPage<CatalogueRow>, GridLoadError> = {
      ok: false,
      error: { code: "unavailable", message: "down" },
    };
    const port = portOver(SMALL, new Set());
    const broken: GridQueryPort<CatalogueRow> = { capabilities: port.capabilities, load: () => Promise.resolve(refused) };
    expect(await catalogueTreeSource(broken).load(FIRST_PAGE, {})).toEqual(refused);
    let reads = 0;
    const second: GridQueryPort<CatalogueRow> = {
      capabilities: port.capabilities,
      load: (query, call) => {
        reads += 1;
        return reads === 1 ? port.load(query, call) : Promise.resolve(refused);
      },
    };
    expect(await catalogueTreeSource(second).load(FIRST_PAGE, {})).toEqual(refused);
    expect(catalogueTreeSource(broken).peek).toBeUndefined();
    expect(catalogueTreeSource(port, false).peek).toBeUndefined();
    expect(catalogueTreeSource(broken).preload).toBeUndefined();
  });

  it("peeks the tree once both reads are held, the same object each time, and preloads the variants after the products", async () => {
    const held = new Set<string>();
    const tree = catalogueTreeSource(portOver(SMALL, held));
    expect(tree.peek?.(FIRST_PAGE)).toBeNull();
    await tree.preload?.(FIRST_PAGE);
    expect(held.size).toBe(2);
    const first = tree.peek?.(FIRST_PAGE);
    expect(first?.rows.map((entry) => entry.id)).toEqual(["P1", "P2"]);
    expect(tree.peek?.(FIRST_PAGE)).toBe(first);

    const productsOnly = new Set<string>();
    const half = catalogueTreeSource(portOver(SMALL, productsOnly));
    productsOnly.add(JSON.stringify(productsQuery(FIRST_PAGE)));
    expect(half.peek?.(FIRST_PAGE)).toBeNull();

    const empty = new Set<string>();
    const nothing = catalogueTreeSource(portOver([], empty));
    await nothing.preload?.(FIRST_PAGE);
    expect(empty.size).toBe(1);
    expect(nothing.peek?.(FIRST_PAGE)?.rows).toEqual([]);

    const variantsHeld = new Set([
      JSON.stringify(
        variantsQuery(
          FIRST_PAGE,
          SMALL.filter((row) => row.parentId === null),
        ),
      ),
    ]);
    await catalogueTreeSource(portOver(SMALL, variantsHeld)).preload?.(FIRST_PAGE);
    expect(variantsHeld.size).toBe(2);

    const unheld: GridQueryPort<CatalogueRow> = { ...portOver(SMALL, new Set()), preload: () => null };
    expect(catalogueTreeSource(unheld).preload?.(FIRST_PAGE)).toBeNull();
  });
});

describe("E3's edit handler", () => {
  /** A server over SMALL whose sends answer `refusal`. */
  function smallServer(
    refusal: string | null = null,
  ): CatalogueServer & { readonly sent: (readonly ShowcaseRowChangeInput[])[] } {
    const sent: (readonly ShowcaseRowChangeInput[])[] = [];
    return {
      sent,
      familiesOf: () => Promise.resolve({ ok: true, rows: SMALL }),
      send: (changes) => {
        sent.push(changes);
        return Promise.resolve(refusal);
      },
    };
  }

  it("checks a supplier's lines in order with the form's rules, keeping a blank price or stock", () => {
    const { rows, refused } = catalogueAfterImport(SMALL, [
      { sourceRow: 2, record: { sku: "SKU-P2", price: 31.5, stock: null } },
      { sourceRow: 3, record: { sku: "SKU-P1-1", price: null, stock: -1 } },
      { sourceRow: 4, record: { sku: "NOPE", price: 1, stock: 1 } },
      { sourceRow: 5, record: { sku: "SKU-P1-2", price: null, stock: 0 } },
    ]);
    expect(rows.find((row) => row.id === "P2")).toMatchObject({ price: 3150, stock: 7 });
    expect(rows.find((row) => row.id === "P1")?.stock).toBe(10);
    expect(refused).toEqual([
      { sourceRow: 3, message: "Stock cannot be below 0." },
      { sourceRow: 4, message: "No product or variant has the SKU NOPE." },
    ]);
  });

  it("commits a supplier's sheet against the rows the API finds, sending only what changed", async () => {
    const server = smallServer();
    const committer = supplierSheetCommitter(server);
    const outcome = await committer.commit({
      mode: "partial",
      records: [{ sourceRow: 2, record: { sku: "X", price: 1, stock: null } }],
    });
    expect(outcome).toEqual({ kind: "committed", rejected: [{ sourceRow: 2, message: "No product or variant has the SKU X." }] });
    expect(server.sent).toEqual([]);
    const line = { sourceRow: 2, record: { sku: "SKU-P2", price: 31, stock: null } };
    expect(await committer.commit({ mode: "partial", records: [line] }, new AbortController().signal)).toEqual({
      kind: "committed",
      rejected: [],
    });
    expect(server.sent).toHaveLength(1);
    expect(await supplierSheetCommitter(smallServer("no")).commit({ mode: "partial", records: [line] })).toEqual({
      kind: "failed",
      message: "no",
      retryable: true,
    });
    const unread: CatalogueServer = { ...server, familiesOf: () => Promise.resolve({ ok: false, reason: "down" }) };
    expect(await supplierSheetCommitter(unread).commit({ mode: "partial", records: [line] })).toEqual({
      kind: "failed",
      message: "down",
      retryable: true,
    });
  });

  it("finds a sheet's families through the API, and refuses what the API refuses", async () => {
    const changes = { execute: vi.fn((): Promise<GridCommandResult> => Promise.resolve({ kind: "applied", commandId: "c" })) };
    const sent = vi.fn();
    const server = catalogueServer(portOver(SMALL, new Set()), changes, sent);
    const found = await server.familiesOf(["SKU-P1-1"], {});
    expect(found.ok && found.rows.map((row) => row.id)).toEqual(["P1", "P1-1", "P1-2"]);
    expect(await server.familiesOf(["NOPE"], {})).toEqual({ ok: true, rows: [] });
    const product = await server.familiesOf(["SKU-P2"], {});
    expect(product.ok && product.rows.map((row) => row.id)).toEqual(["P2"]);
    const broken = catalogueServer(
      {
        capabilities: portOver(SMALL, new Set()).capabilities,
        load: () => Promise.resolve({ ok: false, error: { code: "unavailable", message: "down" } }),
      },
      changes,
      sent,
    );
    expect(await broken.familiesOf(["SKU-P1"], {})).toEqual({ ok: false, reason: "down" });
    expect(await server.send([])).toBeNull();
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("sets a price, and a variant's stock sums its product's again, a row nothing touched staying the same", () => {
    expect(
      applyCatalogueEdit(SMALL, { type: "catalogue.set-price", id: "P2", price: 3100 }).find((row) => row.id === "P2")?.price,
    ).toBe(3100);
    const next = applyCatalogueEdit(SMALL, { type: "catalogue.set-stock", id: "P1-2", stock: 0 });
    expect(next.find((row) => row.id === "P1")?.stock).toBe(10);
    expect(next.find((row) => row.id === "P2")).toBe(SMALL.at(3));
    expect(catalogueChanges(SMALL, next).map((change) => [change.rowId, change.changes])).toEqual([
      ["P1", { stock: 10 }],
      ["P1-2", { stock: 0 }],
    ]);
    expect(catalogueChanges([], [rowOf({ id: "N", parentId: null })]).at(0)?.changes).toEqual({ price: 1000, stock: 0 });
  });
});

describe("E3's draft checks", () => {
  it("turns a sound draft into edits, and an unchanged one into none", () => {
    expect(catalogueEditsOf(SMALL, "P2", { price: 31, stock: 8 })).toEqual({
      ok: true,
      edits: [
        { type: "catalogue.set-price", id: "P2", price: 3100 },
        { type: "catalogue.set-stock", id: "P2", stock: 8 },
      ],
    });
    expect(catalogueEditsOf(SMALL, "P1", { price: 20, stock: null })).toEqual({ ok: true, edits: [] });
  });

  it.each([
    ["P9", { price: 1, stock: 1 }, { price: "This row is no longer in the catalogue." }],
    ["P2", { price: null, stock: 1 }, { price: "Enter a price." }],
    ["P2", { price: -1, stock: 1 }, { price: "A price cannot be below RM 0.00." }],
    ["P2", { price: 30, stock: 1.5 }, { stock: "Stock is a whole number of units." }],
    ["P2", { price: 30, stock: -1 }, { stock: "Stock cannot be below 0." }],
  ])("refuses the draft of %s %o", (id, draft, expected) => {
    expect(catalogueEditsOf(SMALL, id, draft)).toEqual({ ok: false, errors: expected });
  });

  it("keeps a variant at or above its product's price, and a product at or below its cheapest variant", () => {
    expect(catalogueEditsOf(SMALL, "P1-1", { price: 19.99, stock: 10 })).toEqual({
      ok: false,
      errors: { price: `A variant costs at least its product: ${ringgitText(2000)} or more.` },
    });
    expect(catalogueEditsOf(SMALL, "P1", { price: 20.01, stock: null })).toEqual({
      ok: false,
      errors: { price: `A product costs no more than its cheapest variant: ${ringgitText(2000)} or less.` },
    });
  });
});
