import type { GridSort } from "@repo/contracts";
// @vitest-environment jsdom
// Scenario 8, Product KPI Grid, used: the products open by revenue, ten a page, with the band of key figures; a
// guardrail slider moves the breach count and Reset puts it back; a row's menu sets a decision (with Undo); the side
// sheet opens a product; and axe finds nothing serious.
import { PRODUCT_KPI_GUARDRAILS, type ProductKpiRow, ProductKpiRowSchema } from "@repo/contracts/showcase";
import type { GridCommandPort } from "@repo/ui/components/data-table";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  PRODUCT_KPI_DATASET,
  breachesOf,
  DataTableScenario08Example,
  decisionLabel,
  decisionVariant,
  presenceLabel,
  decideProduct,
  guardrailsAfter,
  outsideGuardrails,
  type ProductCommand,
  productKpis,
  productWrites,
  promotionTiles,
  trendSorting,
  withProduct,
  trendTone,
} from "@/features/showcase/examples/data-table/data-table-scenario-08";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedDataset, storedRows } from "./data-table-scenario-api";

const PRODUCTS = storedRows(PRODUCT_KPI_DATASET, ProductKpiRowSchema);
const BY_REVENUE: readonly ProductKpiRow[] = PRODUCTS.toSorted((left, right) => right.revenue - left.revenue);

/** The product with the highest revenue: the first row. */
function topProduct(): ProductKpiRow {
  const top = BY_REVENUE.at(0);
  if (top === undefined) throw new Error("no products");
  return top;
}

/** The figure a KPI card of the band shows. */
function figure(id: string): string {
  const card = document.querySelector(`[data-kpi-id="${id}"]`);
  if (card === null) throw new Error(`no KPI ${id}`);
  return card.textContent;
}

/** A guardrail's slider: the thumb inside the group its label names (jsdom measures nothing, so it reads as hidden). */
function sliderOf(popover: HTMLElement, label: string): HTMLElement {
  return within(within(popover).getByRole("group", { name: label })).getByRole("slider", { hidden: true });
}

/** How many products break a guardrail with the defaults. */
const OUTSIDE = PRODUCTS.filter((product) => breachesOf(product, PRODUCT_KPI_GUARDRAILS).length > 0).length;

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error");
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

describe("DataTableScenario08Example", () => {
  installJsdomUiShims();

  it("draws ten products a page by revenue, with the key figures and no serious accessibility issue", async () => {
    await renderOver(storedApi(PRODUCT_KPI_DATASET), <DataTableScenario08Example />);
    expect(screen.getByRole("grid", { name: "Product KPIs" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Key figures of every product" })).toBeTruthy();
    expect(figure("breaches")).toContain(String(OUTSIDE));
    expect(screen.getAllByRole("row")).toHaveLength(11);
    const [, firstBodyRow] = screen.getAllByRole("row");
    expect(firstBodyRow?.textContent).toContain(topProduct().name);
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("shows one status segment at a time, the band still rolling up every product", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(PRODUCT_KPI_DATASET), <DataTableScenario08Example />);
    const segments = screen.getByRole("group", { name: "Status segment" });
    const fixing = PRODUCTS.filter((product) => product.status === "fix");
    await user.click(within(segments).getByRole("button", { name: "Fix" }));
    await waitFor((): void => {
      expect(screen.getAllByRole("row")).toHaveLength(Math.min(10, fixing.length) + 1);
    });
    expect(figure("breaches")).toContain(String(OUTSIDE));
    await user.click(within(segments).getByRole("button", { name: "Fix" }));
    await waitFor((): void => {
      expect(screen.getAllByRole("row")).toHaveLength(11);
    });
  });

  it("counts every product outside a raised margin guardrail, then resets", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(PRODUCT_KPI_DATASET), <DataTableScenario08Example />);
    await user.click(screen.getByRole("button", { name: "Guardrails" }));
    const popover = await screen.findByRole("dialog", { name: "Guardrails" });
    const margin = sliderOf(popover, "Margin at least");
    fireEvent.keyDown(margin, { key: "End" });
    await waitFor((): void => {
      expect(figure("breaches")).toContain(String(PRODUCTS.length));
    });
    expect(within(popover).getByText("60 %")).toBeTruthy();
    fireEvent.keyDown(sliderOf(popover, "Revenue at least"), { key: "Home" });
    fireEvent.keyDown(sliderOf(popover, "Discount at most"), { key: "End" });
    await user.click(within(popover).getByRole("button", { name: "Reset" }));
    await waitFor((): void => {
      expect(figure("breaches")).toContain(String(OUTSIDE));
    });
    expect(await accessibilityViolations(popover)).toEqual([]);
  });

  it("sets a decision from a row's menu, then puts it back with Undo", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(PRODUCT_KPI_DATASET), <DataTableScenario08Example />);
    const top = topProduct();
    const next = top.decision === "promote" ? "Keep" : "Promote";
    await user.click(screen.getByRole("button", { name: `Actions for ${top.name}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: next }));
    expect(await screen.findByText(`${top.name}: ${next}.`)).toBeTruthy();
    expect(document.querySelector(`tr[data-row-id="${top.id}"]`)?.textContent).toContain(next);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor((): void => {
      expect(document.querySelector(`tr[data-row-id="${top.id}"]`)?.textContent).toContain(decisionLabel(top.decision));
    });
  });

  it("picks a decision in its cell on the API, and Undo edit writes the earlier one back", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(PRODUCT_KPI_DATASET), <DataTableScenario08Example />);
    const top = topProduct();
    const next = top.decision === "reprice" ? "Keep" : "Reprice";
    const cell = document.querySelector<HTMLElement>(`tr[data-row-id="${top.id}"] > td[data-column-id="decision"]`);
    if (cell === null) throw new Error("no decision cell");
    await user.dblClick(cell);
    await user.click(await screen.findByRole("option", { name: next }));
    await waitFor((): void => {
      expect(cell.textContent).toContain(next);
    });
    await user.click(screen.getByRole("button", { name: "Undo edit" }));
    await waitFor((): void => {
      expect(cell.textContent).toContain(decisionLabel(top.decision));
    });
  });

  it.each([
    ["Promotions, 26 weeks", "promoWeekCount", (product: ProductKpiRow): number => product.promoWeekCount],
    ["Markets", "marketPresenceTotal", (product: ProductKpiRow): number => product.marketPresenceTotal],
  ])("sorts %s on the API by the total it stores, the most first", async (name, field, total) => {
    const user = userEvent.setup();
    const api = storedApi(PRODUCT_KPI_DATASET);
    await renderOver(api, <DataTableScenario08Example />);
    const header = screen.getByRole("columnheader", { name: new RegExp(`^${name}`, "u") });
    await user.click(within(header).getByRole("button", { name: new RegExp(`^${name}`, "u") }));
    await waitFor((): void => {
      expect(api.asked.at(-1)?.query.sorting.at(0)).toEqual({ field, direction: "desc", nulls: "last" });
    });
    const most = Math.max(...PRODUCTS.map(total));
    await waitFor((): void => {
      const [, firstBodyRow] = screen.getAllByRole("row");
      const first = PRODUCTS.find((product) => product.id === firstBodyRow?.getAttribute("data-row-id"));
      expect(first === undefined ? null : total(first)).toBe(most);
    });
  });

  it("stores each product's promotion weeks and market presence added up, as the lists hold them", () => {
    for (const product of PRODUCTS) {
      expect(product.promoWeekCount).toBe(product.promoWeeks.filter((week) => week === 1).length);
      expect(product.marketPresenceTotal).toBe(product.marketPresence.reduce((sum, level) => sum + level, 0));
    }
  });

  it("opens a product in the side sheet", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(PRODUCT_KPI_DATASET), <DataTableScenario08Example />);
    const top = topProduct();
    await user.click(screen.getByRole("button", { name: `Open ${top.name}` }));
    const dialog = await screen.findByRole("dialog", { name: top.name });
    expect(within(dialog).getByText(top.sku)).toBeTruthy();
    expect(within(dialog).getByRole("region", { name: "Markets" })).toBeTruthy();
    expect(await accessibilityViolations(dialog)).toEqual([]);
  });
});

describe("the product board", () => {
  it("names the guardrails a product breaks", () => {
    const top = topProduct();
    const strict = { minRevenue: top.revenue + 1, minMargin: 100, maxDiscount: -1 };
    expect(breachesOf(top, strict).map((chip) => chip.label)).toEqual(["Revenue low", "Margin low", "Discount high"]);
    expect(breachesOf(top, { minRevenue: 0, minMargin: 0, maxDiscount: 100 })).toEqual([]);
    expect(trendTone(top, strict)).toBe("danger");
    expect(trendTone(top, PRODUCT_KPI_GUARDRAILS)).toBe(top.revenue < PRODUCT_KPI_GUARDRAILS.minRevenue ? "danger" : "info");
    expect(trendTone({ ...top, revenue: PRODUCT_KPI_GUARDRAILS.minRevenue }, PRODUCT_KPI_GUARDRAILS)).toBe("info");
  });

  it("follows the guardrails in the band, and counts outside them through one OR filter", () => {
    const stored = showcaseKpisOf(storedDataset(PRODUCT_KPI_DATASET).meta.kpis);
    const kpis = productKpis(stored, new Map([["revenue:sum", 42]]), new Map([["id:count", 7]]), {
      ...PRODUCT_KPI_GUARDRAILS,
      minMargin: 40,
    });
    expect(kpis.find((kpi) => kpi.id === "margin")?.value.target).toBe(40);
    expect(kpis.find((kpi) => kpi.id === "revenue")?.value.current).toBe(42);
    expect(kpis.find((kpi) => kpi.id === "breaches")?.value.current).toBe(7);
    const none = productKpis(stored, new Map(), new Map(), PRODUCT_KPI_GUARDRAILS);
    expect(none.find((kpi) => kpi.id === "breaches")?.value.current).toBe(0);
    expect(outsideGuardrails({ minRevenue: 1, minMargin: 2, maxDiscount: 3 })).toEqual({
      filter: {
        kind: "group",
        combinator: "or",
        children: [
          { kind: "condition", field: "revenue", operator: "lt", value: 1 },
          { kind: "condition", field: "margin", operator: "lt", value: 2 },
          { kind: "condition", field: "discount", operator: "gt", value: 3 },
        ],
      },
      search: "",
    });
    expect(guardrailsAfter(PRODUCT_KPI_GUARDRAILS, { kind: "guardrails", guardrails: { minMargin: 9 } }).minMargin).toBe(9);
    expect(guardrailsAfter({ ...PRODUCT_KPI_GUARDRAILS, minMargin: 9 }, { kind: "reset" })).toEqual(PRODUCT_KPI_GUARDRAILS);
  });

  it("sorts the trend by the revenue behind it, once", () => {
    const asc: Omit<GridSort, "field"> = { direction: "asc", nulls: "last" };
    expect(
      trendSorting([
        { field: "weeklyRevenue", ...asc },
        { field: "revenue", ...asc },
        { field: "name", ...asc },
      ]),
    ).toEqual([
      { field: "revenue", ...asc },
      { field: "name", ...asc },
    ]);
  });

  it("writes a decision from the menu, Undo or its cell, and nothing for another cell or a value that is no decision", async () => {
    const datasetId = PRODUCT_KPI_DATASET;
    expect(productWrites({ type: "decide-product", commandId: "c1", rowId: "r1", decision: "keep" })).toEqual([
      { datasetId, rowId: "r1", changes: { decision: "keep" }, version: null },
    ]);
    /** A cell edit of row r1. */
    const edit = (columnId: string, value: string): ProductCommand => ({
      type: "cell.edit",
      commandId: "c2",
      rowId: "r1",
      columnId,
      value,
      previous: null,
      origin: "edit",
    });
    expect(productWrites(edit("decision", "reprice"))).toEqual([
      { datasetId, rowId: "r1", columnId: "decision", changes: { decision: "reprice" }, version: null },
    ]);
    expect(productWrites(edit("decision", "sell"))).toBeNull();
    expect(productWrites(edit("name", "keep"))).toBeNull();

    const onDecided = vi.fn();
    const refusing: GridCommandPort<ProductCommand> = {
      execute: async (sent) => ({ kind: "rejected", commandId: sent.commandId, reason: "No", issues: [] }),
    };
    await decideProduct(refusing, topProduct(), "keep", onDecided);
    expect(onDecided).not.toHaveBeenCalled();
    const act = vi.fn();
    withProduct({ original: { id: "not a product" } }, act);
    expect(act).not.toHaveBeenCalled();
    withProduct({ original: topProduct() }, act);
    expect(act).toHaveBeenCalledWith(topProduct());
  });

  it("names and tints every decision, and every presence level", () => {
    const decisions = ProductKpiRowSchema.shape.decision.options;
    expect(decisions.map(decisionLabel)).toEqual(["Undecided", "Keep", "Promote", "Reprice", "Delist"]);
    expect(decisions.map(decisionVariant)).toEqual(["outline", "secondary", "success", "warning", "destructive"]);
    expect([3, 2, 1, 0, undefined].map(presenceLabel)).toEqual(["Strong", "Steady", "Light", "None", "None"]);
  });

  it("draws a solid tile for each promotion week and an outline for the rest", () => {
    const top = topProduct();
    const tiles = promotionTiles(top);
    expect(tiles).toHaveLength(top.promoWeeks.length);
    expect(tiles.filter((tile) => tile.fill === "solid")).toHaveLength(top.promoWeeks.filter((week) => week === 1).length);
  });
});
