// @vitest-environment jsdom
import { type CategoryMarginRow, CategoryMarginRowSchema } from "@repo/contracts/showcase";
import { fireEvent, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  CATEGORY_MARGIN_DATASET,
  DataTableScenario24Example,
  promotionTiles,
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
import { expectOpeningQuery, renderOver, settle, storedApi, storedDataset, storedRows } from "./data-table-scenario-api";

useScenarioHarness();

/** The 52 rows of the tree the API stores. */
const CATEGORY_MARGIN_ROWS = storedRows(CATEGORY_MARGIN_DATASET, CategoryMarginRowSchema);

/** The departments: the tree's roots. */
const DEPARTMENT_ROWS = CATEGORY_MARGIN_ROWS.filter((row) => row.parentId === null);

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
  it("opens on the four departments, read as the tree's top level, the name pinned, under revenue, gross profit and margin against the prior year", async () => {
    const api = storedApi(CATEGORY_MARGIN_DATASET);
    await renderOver(api, <DataTableScenario24Example />);
    expectOpeningQuery(api, CATEGORY_MARGIN_DATASET, [], 10);
    expect(api.asked.at(0)?.query.parentId ?? null).toBeNull();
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
    fireEvent.click(await within(table).findByRole("button", { name: "Expand Fresh" }));
    await settle((): void => {
      expect(rowIds(table)).toEqual(["d1", "d1c1", "d1c2", "d1c3", "d2", "d3", "d4"]);
    });
    fireEvent.click(await within(table).findByRole("button", { name: "Expand Bakery" }));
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

  it("sorts the departments by a month's margin on the API, the month's own field", async () => {
    const api = storedApi(CATEGORY_MARGIN_DATASET);
    await renderOver(api, <DataTableScenario24Example />);
    const table = tableNamed("Category margin");
    const [january] = within(table).getAllByRole("button", { name: /^Jan/u });
    if (january === undefined) throw new Error("No January header");
    fireEvent.click(january);
    const lowestFirst = DEPARTMENT_ROWS.toSorted((left, right) => (left.margin["2026-01"] ?? 0) - (right.margin["2026-01"] ?? 0));
    await settle((): void => {
      expect(api.asked.at(-1)?.query.sorting.at(0)?.field).toBe("margin-2026-01");
      expect(rowIds(table).toSorted()).toEqual(lowestFirst.map((row) => row.id).toSorted());
    });
    const direction = api.asked.at(-1)?.query.sorting.at(0)?.direction;
    const order = direction === "asc" ? lowestFirst : lowestFirst.toReversed();
    expect(rowIds(table)).toEqual(order.map((row) => row.id));
  });

  it("reads each month's stored margin and revenue fields back by month, and refuses a row without one", () => {
    const stored = storedDataset(CATEGORY_MARGIN_DATASET).rows.at(0);
    const row = rowOf("d1");
    expect(row.margin["2026-03"]).toBe(stored?.["margin-2026-03"]);
    expect(row.revenue["2026-12"]).toBe(stored?.["revenue-2026-12"]);
    expect(Object.keys(row.margin)).toHaveLength(12);
    const { ["revenue-2026-05"]: _dropped, ...missing } = stored ?? {};
    expect(CategoryMarginRowSchema.safeParse(missing).success).toBe(false);
  });

  it("fills the weeks with a promotion", () => {
    const tiles = promotionTiles({ ...rowOf("d1"), promoWeeks: [1, 0] });
    expect(tiles).toEqual([
      { label: "Week 1: promotion", tone: "info", fill: "solid" },
      { label: "Week 2: no promotion", tone: "muted", fill: "soft" },
    ]);
  });
});
