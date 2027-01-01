// @vitest-environment jsdom
import { type InventoryDepartment, type InventoryRow, InventoryRowSchema, type InventoryStatus } from "@repo/contracts/showcase";
import { textImportParser, type CommitOutcome } from "@repo/ui-kit-logic";
import { gridErr, type GridLoadError } from "@repo/ui-kit-logic";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  DataTableScenario29Example,
  departmentTone,
  INVENTORY_SIZE,
  inventoryDatasetOf,
  linesOfSkus,
  linesOfSkusQuery,
  linesAfterCounts,
  recounted,
  recountChanges,
  stockCountCommitter,
} from "@/features/showcase/examples/data-table/data-table-scenario-29";

import type { ShowcaseApiFake } from "../../../../../../test/showcase/fake-showcase-api";
import {
  bodyCell,
  kpiLabels,
  kpiTile,
  pageViolations,
  rowIds,
  tableNamed,
  useScenarioHarness,
} from "./data-table-scenario-16-30-harness";
import { fixtureDataset, fixturesApi, renderOver } from "./data-table-scenario-api";
import { chooseView, saveViewAs } from "./data-table-wiring-test-kit";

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
  localStorage.clear();
});

const DEPARTMENTS: readonly InventoryDepartment[] = ["Homeware", "Kitchen", "Pantry", "Stationery", "Outdoor"];
const STATUSES: readonly InventoryStatus[] = ["in stock", "low", "out of stock"];

/** Stock line `index` of the test's list: every figure spread by the index. */
function stockLine(index: number): InventoryRow {
  const number = String(index + 1).padStart(5, "0");
  const status = STATUSES.at(index % STATUSES.length) ?? "in stock";
  const count = status === "out of stock" ? 0 : 5 + (index % 40);
  return InventoryRowSchema.parse({
    id: `IN-${number}`,
    sku: `SKU-${number}`,
    name: `Item ${number}`,
    department: DEPARTMENTS.at(index % DEPARTMENTS.length),
    supplier: `Supplier ${String(index % 7)}`,
    opening: count,
    receipts: 0,
    sales: 0,
    adjustments: 0,
    closing: count,
    monthEndCount: count,
    countVariance: 0,
    unitCost: 100 + ((index * 31) % 900),
    stockValue: count * (100 + ((index * 31) % 900)),
    stockFlow: Array.from({ length: 12 }, () => count),
    reorderPoint: 10,
    reorderQuantity: 24,
    needsReorder: status !== "in stock",
    poValue: status === "in stock" ? 0 : 24 * (100 + ((index * 31) % 900)),
    status,
  });
}

/** The test's stock lines. */
const ROWS: readonly InventoryRow[] = Array.from({ length: LINES }, (_, index) => stockLine(index));

/** The API, holding the test's lines under the stored description of the inventory. */
function inventoryApi(): ShowcaseApiFake {
  return fixturesApi(
    new Map([[inventoryDatasetOf(LINES), fixtureDataset("inventory-manager", ROWS, inventoryDatasetOf(LINES))]]),
  );
}

/** The test's line at `index`. */
function lineAt(index: number): InventoryRow {
  const row = ROWS.at(index);
  if (row === undefined) throw new Error(`No line ${String(index)}`);
  return row;
}

/** The mounted lines, as the test's rows. */
function mountedLines(table: HTMLElement): readonly InventoryRow[] {
  const ids = new Set(rowIds(table));
  return ROWS.filter((row) => ids.has(row.id));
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
  it("asks the API for a cursor page of lines, mounts only a window of them, SKU pinned, under the key figures", async () => {
    expect(INVENTORY_SIZE).toBe(10_000);
    expect(inventoryDatasetOf(INVENTORY_SIZE)).toBe("inventory-manager");
    const api = inventoryApi();
    await renderOver(api, <DataTableScenario29Example size={LINES} />);
    expect(api.asked.at(0)).toEqual({
      datasetId: "inventory-manager-400",
      query: {
        sorting: [],
        filter: null,
        search: "",
        pagination: { kind: "cursor", cursor: null, pageSize: 100 },
        grouping: [],
      },
    });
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

  it("narrows to one department, then to the lines out of stock in it", async () => {
    await renderOver(inventoryApi(), <DataTableScenario29Example size={LINES} />);
    const table = tableNamed("Stock lines");
    pick(/Department/u, "Pantry");
    await waitFor((): void => {
      expect(mountedLines(table).length).toBeGreaterThan(0);
      expect(mountedLines(table).every((row) => row.department === "Pantry")).toBe(true);
    });
    pick(/Status/u, "Out of stock");
    await waitFor((): void => {
      expect(mountedLines(table).every((row) => row.status === "out of stock")).toBe(true);
    });
    const first = mountedLines(table).at(0);
    expect(first).toMatchObject({ department: "Pantry", status: "out of stock" });
    expect(bodyCell(table, first?.id ?? "", "status").textContent).toContain("Out of stock");
    expect(bodyCell(table, first?.id ?? "", "needsReorder").textContent).toContain("Reorder");
  });

  it("finds a line by its SKU, and sorts by stock value, highest first", async () => {
    await renderOver(inventoryApi(), <DataTableScenario29Example size={LINES} />);
    const table = tableNamed("Stock lines");
    fireEvent.click(within(table).getByRole("button", { name: /^Stock value/u }));
    const highest = Math.max(...ROWS.map((row) => row.stockValue));
    await waitFor((): void => {
      expect(mountedLines(table).find((row) => row.id === rowIds(table).at(0))?.stockValue).toBe(highest);
    });
    const wanted = lineAt(350);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search rows" }), { target: { value: wanted.sku } });
    await waitFor((): void => expect(rowIds(table)).toContain(wanted.id));
    expect(mountedLines(table).every((row) => row.sku.includes(wanted.sku) || row.name.includes(wanted.sku))).toBe(true);
  });

  it("gives each department its own badge tone, and an unknown one a plain badge", () => {
    expect(departmentTone("Pantry")).toBe("green");
    expect(departmentTone("Garden")).toBe("secondary");
  });

  it("shows only the lines to reorder in one press, and keeps that as a view to come back to", async () => {
    const user = userEvent.setup();
    await renderOver(inventoryApi(), <DataTableScenario29Example size={LINES} />);
    const table = tableNamed("Stock lines");
    const quick = screen.getByRole("group", { name: "Quick filters" });
    await user.click(within(quick).getByRole("button", { name: /^Needs reorder/u }));
    await waitFor((): void => expect(mountedLines(table).every((row) => row.needsReorder)).toBe(true));
    await saveViewAs(user, "To reorder");
    await user.click(within(quick).getByRole("button", { name: /^Needs reorder/u }));
    await waitFor((): void => expect(mountedLines(table).some((row) => !row.needsReorder)).toBe(true));
    await chooseView(user, "To reorder");
    await waitFor((): void => expect(mountedLines(table).every((row) => row.needsReorder)).toBe(true));
  });

  it("recounts a line from the month-end count sheet, and lists a SKU no line has", async () => {
    const user = userEvent.setup();
    await renderOver(inventoryApi(), <DataTableScenario29Example size={LINES} importParsers={[textImportParser()]} />);
    const table = tableNamed("Stock lines");
    const line = lineAt(0);
    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog", { name: "Import records" });
    const sheet = `SKU,Counted\n${line.sku},0\nNO-SUCH-SKU,4\n`;
    await user.upload(within(dialog).getByLabelText("File to import"), new File([sheet], "counts.csv", { type: "text/csv" }));
    await user.click(await within(dialog).findByRole("button", { name: /^Import 2 rows/u }));
    expect(await within(dialog).findByText(/No stock line has the SKU NO-SUCH-SKU\./u)).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor((): void => expect(bodyCell(table, line.id, "status").textContent).toContain("Out of stock"));
  });

  it("recounts a line by the dataset's rules, and leaves the lines a sheet does not name", async () => {
    const line = { ...lineAt(0), reorderPoint: 10, reorderQuantity: 24, unitCost: 500, closing: 30 };
    expect(recounted(line, 30)).toMatchObject({
      countVariance: 0,
      stockValue: 15_000,
      needsReorder: false,
      poValue: 0,
      status: "in stock",
    });
    expect(recounted(line, 8)).toMatchObject({ countVariance: -22, needsReorder: true, poValue: 12_000, status: "low" });
    expect(recounted(line, 0)).toMatchObject({ needsReorder: true, status: "out of stock" });
    const [first, second] = [lineAt(0), lineAt(1)];
    const after = linesAfterCounts([first, second], [{ sku: first.sku, monthEndCount: 0 }]);
    expect(after.at(0)?.monthEndCount).toBe(0);
    expect(after.at(1)).toBe(second);
    const asked: string[][] = [];
    const sent: InventoryRow[][] = [];
    const committer = stockCountCommitter(
      (skus) => {
        asked.push([...skus]);
        return Promise.resolve([first]);
      },
      (lines) => {
        sent.push([...lines]);
        return Promise.resolve();
      },
    );
    const outcome: CommitOutcome = await committer.commit({
      mode: "partial",
      records: [
        { sourceRow: 2, record: { sku: first.sku, monthEndCount: 3 } },
        { sourceRow: 3, record: { sku: "X", monthEndCount: 1 } },
      ],
    });
    expect(asked).toEqual([[first.sku, "X"]]);
    expect(sent).toEqual([[recounted(first, 3)]]);
    const unmatched = stockCountCommitter(
      () => Promise.resolve([]),
      (lines) => {
        sent.push([...lines]);
        return Promise.resolve();
      },
    );
    await unmatched.commit({ mode: "partial", records: [{ sourceRow: 2, record: { sku: "X", monthEndCount: 1 } }] });
    expect(sent).toHaveLength(1);
    const down: GridLoadError = { code: "unavailable", message: "down" };
    const refused = await linesOfSkus({ load: () => Promise.resolve(gridErr(down)) }, ["A"]);
    expect(refused).toEqual([]);
    expect(linesOfSkusQuery(["A"]).filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "sku", operator: "in", values: ["A"] }],
    });
    expect(recountChanges({ type: "recount", commandId: "c", datasetId: "d", lines: [recounted(first, 3)] })).toEqual([
      {
        datasetId: "d",
        rowId: first.id,
        changes: expect.objectContaining({ monthEndCount: 3, countVariance: 3 - first.closing }),
        version: null,
      },
    ]);
    expect(outcome).toEqual({ kind: "committed", rejected: [{ sourceRow: 3, message: "No stock line has the SKU X." }] });
  });
});
