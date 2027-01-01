// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  DataTableScenario29Example,
  departmentTone,
  INVENTORY_SIZE,
  inventoryRows,
} from "@/features/showcase/examples/data-table/data-table-scenario-29";
import type { InventoryRow } from "@/features/showcase/sample-data/data-grid";

import {
  bodyCell,
  kpiLabels,
  kpiTile,
  pageViolations,
  renderScenario,
  rowIds,
  tableNamed,
  useScenarioHarness,
} from "./data-table-scenario-16-30-harness";

useScenarioHarness();

// A few hundred lines prove the window, the filters and the search; the page's 10,000 are for the browser.
const LINES = 400;

// jsdom lays nothing out: a 480 by 1280 viewport with rows 40 tall, so the row window has rows to mount and settles.
let viewport: readonly { mockRestore: () => void }[] = [];
beforeEach((): void => {
  viewport = [
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480),
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1280),
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40),
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 150, 40)),
  ];
});
afterEach((): void => {
  for (const spy of viewport) spy.mockRestore();
});

/** The seeded line at `index`. */
function lineAt(index: number): InventoryRow {
  const row = inventoryRows(LINES).at(index);
  if (row === undefined) throw new Error(`No line ${String(index)}`);
  return row;
}

/** The mounted lines, as the seeded rows. */
function mountedLines(table: HTMLElement): readonly InventoryRow[] {
  const ids = new Set(rowIds(table));
  return inventoryRows(LINES).filter((row) => ids.has(row.id));
}

/** Opens the filter named `filter` and picks `option`. */
function pick(filter: RegExp, option: string): void {
  act((): void => {
    fireEvent.click(screen.getByRole("combobox", { name: filter }));
  });
  const choice = screen.getByRole("option", { name: option });
  act((): void => {
    fireEvent.pointerDown(choice, { pointerType: "mouse" });
    fireEvent.click(choice);
  });
}

describe("scenario 29, Inventory Manager", () => {
  it("makes the seeded lines once, mounts only a window of them, SKU pinned, under the key figures", async () => {
    expect(INVENTORY_SIZE).toBe(10_000);
    expect(inventoryRows(LINES)).toHaveLength(LINES);
    expect(inventoryRows(LINES)).toBe(inventoryRows(LINES));
    renderScenario(<DataTableScenario29Example size={LINES} />);
    const table = tableNamed("Stock lines");
    const mounted = rowIds(table);
    expect(mounted.length).toBeGreaterThan(0);
    expect(mounted.length).toBeLessThan(60);
    expect(mounted.at(0)).toBe(lineAt(0).id);
    expect(bodyCell(table, lineAt(0).id, "sku").getAttribute("data-pinned")).toBe("start");
    expect(kpiLabels("Stock position")).toEqual(["stockValue", "reorder", "poDraft", "countVariance"]);
    expect(kpiTile("poDraft").textContent).toMatch(/RM 250,000/u);
    expect(screen.getByRole("columnheader", { name: /^This month \(units\)/u })).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("narrows to one department, then to the lines out of stock in it", () => {
    renderScenario(<DataTableScenario29Example size={LINES} />);
    const table = tableNamed("Stock lines");
    pick(/Department/u, "Pantry");
    expect(mountedLines(table).length).toBeGreaterThan(0);
    expect(mountedLines(table).every((row) => row.department === "Pantry")).toBe(true);
    pick(/Status/u, "Out of stock");
    const first = mountedLines(table).at(0);
    expect(first).toMatchObject({ department: "Pantry", status: "out of stock" });
    expect(bodyCell(table, first?.id ?? "", "status").textContent).toContain("Out of stock");
    expect(bodyCell(table, first?.id ?? "", "needsReorder").textContent).toContain("Reorder");
  });

  it("finds a line by its SKU, and sorts by stock value, highest first", async () => {
    renderScenario(<DataTableScenario29Example size={LINES} />);
    const table = tableNamed("Stock lines");
    fireEvent.click(within(table).getByRole("button", { name: /^Stock value/u }));
    const highest = Math.max(...inventoryRows(LINES).map((row) => row.stockValue));
    expect(mountedLines(table).find((row) => row.id === rowIds(table).at(0))?.stockValue).toBe(highest);
    const wanted = lineAt(350);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search rows" }), { target: { value: wanted.sku } });
    await waitFor((): void => expect(rowIds(table)).toContain(wanted.id));
    expect(mountedLines(table).every((row) => row.sku.includes(wanted.sku) || row.name.includes(wanted.sku))).toBe(true);
  });

  it("gives each department its own badge tone, and an unknown one a plain badge", () => {
    expect(departmentTone("Pantry")).toBe("green");
    expect(departmentTone("Garden")).toBe("secondary");
  });
});
