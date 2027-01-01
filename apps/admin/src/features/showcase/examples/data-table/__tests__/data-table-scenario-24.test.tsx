// @vitest-environment jsdom
import { type CategoryMarginRow, CategoryMarginRowSchema } from "@repo/contracts/showcase";
import { fireEvent, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  CATEGORY_MARGIN_DATASET,
  DataTableScenario24Example,
  promotionTiles,
  treeOf,
} from "@/features/showcase/examples/data-table/data-table-scenario-24";

import {
  bodyCell,
  kpiLabels,
  kpiTile,
  pageViolations,
  rowIds,
  tableNamed,
  useScenarioHarness,
} from "./data-table-scenario-16-30-harness";
import { expectOpeningQuery, renderOver, settle, storedApi, storedRows } from "./data-table-scenario-api";

useScenarioHarness();

/** The 52 rows of the tree the API stores. */
const CATEGORY_MARGIN_ROWS = storedRows(CATEGORY_MARGIN_DATASET, CategoryMarginRowSchema);

/** The tree of those rows. */
const TREE = treeOf(CATEGORY_MARGIN_ROWS);

/** The departments: the tree's roots. */
const DEPARTMENT_ROWS = TREE.roots;

/** The stored row whose id is `id`. */
function rowOf(id: string): CategoryMarginRow {
  const row = CATEGORY_MARGIN_ROWS.find((each) => each.id === id);
  if (row === undefined) throw new Error(`No row ${id}`);
  return row;
}

/** Whether the table draws a body cell for the column `columnId`. */
function hasColumn(table: HTMLElement, columnId: string): boolean {
  return table.querySelector(`tbody [data-column-id="${columnId}"]`) !== null;
}

describe("scenario 24, Category Margin", () => {
  it("opens on the four departments, reading every row through the analytics shim, the name pinned, under revenue, gross profit and margin against the prior year", async () => {
    const api = storedApi(CATEGORY_MARGIN_DATASET);
    await renderOver(api, <DataTableScenario24Example />);
    expectOpeningQuery(api, CATEGORY_MARGIN_DATASET, [], 1000);
    const table = tableNamed("Category margin");
    expect(rowIds(table)).toEqual(DEPARTMENT_ROWS.map((row) => row.id));
    expect(rowIds(table)).toEqual(["d1", "d2", "d3", "d4"]);
    expect(bodyCell(table, "d1", "name").getAttribute("data-pinned")).toBe("start");
    expect(bodyCell(table, "d1", "yearRevenue").textContent).toMatch(/RM/u);
    expect(kpiLabels("Key figures")).toEqual(["revenue", "profit", "margin"]);
    expect(kpiTile("margin").textContent).toMatch(/%/u);
    expect(await pageViolations()).toEqual([]);
  });

  it("drills from a department to its categories and from a category to its lines", async () => {
    await renderOver(storedApi(CATEGORY_MARGIN_DATASET), <DataTableScenario24Example />);
    const table = tableNamed("Category margin");
    fireEvent.click(within(table).getByRole("button", { name: "Expand Fresh" }));
    await settle((): void => {
      expect(rowIds(table)).toEqual(["d1", "d1c1", "d1c2", "d1c3", "d2", "d3", "d4"]);
    });
    fireEvent.click(within(table).getByRole("button", { name: "Expand Bakery" }));
    await settle((): void => {
      expect(rowIds(table).slice(0, 6)).toEqual(["d1", "d1c1", "d1c2", "d1c2l1", "d1c2l2", "d1c2l3"]);
    });
    await settle((): void => {
      expect(bodyCell(table, "d1c2l2", "name").textContent).toContain(rowOf("d1c2l2").name);
    });
  });

  it("folds the margin months to December and opens the revenue months", async () => {
    await renderOver(storedApi(CATEGORY_MARGIN_DATASET), <DataTableScenario24Example />);
    const table = tableNamed("Category margin");
    expect(hasColumn(table, "margin-2026-01")).toBe(true);
    expect(hasColumn(table, "revenue-2026-01")).toBe(false);
    expect(hasColumn(table, "revenue-2026-12")).toBe(true);
    fireEvent.click(within(table).getByRole("button", { name: "Collapse Margin by month" }));
    await settle((): void => {
      expect(hasColumn(table, "margin-2026-01")).toBe(false);
    });
    await settle((): void => {
      expect(hasColumn(table, "margin-2026-12")).toBe(true);
    });
    fireEvent.click(within(table).getByRole("button", { name: "Expand Revenue by month" }));
    await settle((): void => {
      expect(hasColumn(table, "revenue-2026-01")).toBe(true);
    });
  });

  it("sorts the departments by their year margin, highest first", async () => {
    await renderOver(storedApi(CATEGORY_MARGIN_DATASET), <DataTableScenario24Example />);
    const table = tableNamed("Category margin");
    fireEvent.click(within(table).getByRole("button", { name: /^Year margin/u }));
    const highestFirst = DEPARTMENT_ROWS.toSorted((left, right) => right.marginRate - left.marginRate).map((row) => row.id);
    await settle((): void => {
      expect(rowIds(table)).toEqual(highestFirst);
    });
  });

  it("fills the weeks with a promotion, and gives a line no children", () => {
    const tiles = promotionTiles({ ...rowOf("d1"), promoWeeks: [1, 0] });
    expect(tiles).toEqual([
      { label: "Week 1: promotion", tone: "info", fill: "solid" },
      { label: "Week 2: no promotion", tone: "muted", fill: "soft" },
    ]);
    expect(TREE.childrenOf(rowOf("d1c1l1"))).toBeUndefined();
    expect(TREE.childrenOf(rowOf("d1"))?.map((row) => row.id)).toEqual(["d1c1", "d1c2", "d1c3"]);
  });
});
