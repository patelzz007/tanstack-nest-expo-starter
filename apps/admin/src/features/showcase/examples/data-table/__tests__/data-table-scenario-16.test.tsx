// @vitest-environment jsdom
import { StoreKpiRowSchema } from "@repo/contracts/showcase";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import {
  DataTableScenario16Example,
  STORE_COLUMN_WIDTH,
  formatTone,
  groupIdOf,
  HOME_MARKET,
  monthlySeries,
  paceTone,
  salesMaxRinggit,
  STORE_KPI_DATASET,
} from "@/features/showcase/examples/data-table/data-table-scenario-16";

import { kpiLabels, pageViolations, rowIds, tableNamed, useScenarioHarness } from "./data-table-scenario-16-30-harness";
import { expectOpeningAnalytics, renderOver, settle, storedApi, storedRows } from "./data-table-scenario-api";

useScenarioHarness();

/** The 94 stores the API stores. */
const STORE_KPI_ROWS = storedRows(STORE_KPI_DATASET, StoreKpiRowSchema);

/** The markets' names, best-selling first, as the rail orders them. */
function marketsBySales(): string[] {
  const totals = new Map<string, number>();
  for (const row of STORE_KPI_ROWS) totals.set(row.country, (totals.get(row.country) ?? 0) + row.sales);
  return [...totals.entries()].toSorted(([, left], [, right]) => right - left).map(([country]) => country);
}

/** The stores of one market, best-selling first. */
function storesOf(country: string): string[] {
  return STORE_KPI_ROWS.filter((row) => row.country === country)
    .toSorted((left, right) => right.sales - left.sales)
    .map((row) => row.id);
}

/** The group rows' data-group-id values, in order. */
function groupIds(table: HTMLElement): string[] {
  return [...table.querySelectorAll('tr[data-slot="data-table-group-row"]')].map(
    (row) => row.getAttribute("data-group-id") ?? "",
  );
}

describe("scenario 16, Store KPI Board", () => {
  it("narrows every rail to one store format from its preset, and back to every store", async () => {
    const user = userEvent.setup();
    const api = storedApi(STORE_KPI_DATASET);
    await renderOver(api, <DataTableScenario16Example />);
    expectOpeningAnalytics(api, STORE_KPI_DATASET, ["country"]);
    const table = tableNamed("Store KPI board");
    const formats = screen.getByRole("group", { name: "Store format" });
    await user.click(within(formats).getByRole("button", { name: "Mall" }));
    const malls = new Set(STORE_KPI_ROWS.filter((row) => row.format === "Mall").map((row) => row.id));
    await waitFor((): void => {
      expect(rowIds(table)).toEqual(storesOf(HOME_MARKET).filter((id) => malls.has(id)));
    });
    await user.click(within(formats).getByRole("button", { name: "Mall" }));
    await waitFor((): void => {
      expect(rowIds(table)).toEqual(storesOf(HOME_MARKET));
    });
  });

  it("draws one rail per stored market, best-selling first, with only the home market's stores open", async () => {
    await renderOver(storedApi(STORE_KPI_DATASET), <DataTableScenario16Example />);
    const table = tableNamed("Store KPI board");
    expect(groupIds(table)).toEqual(marketsBySales().map(groupIdOf));
    expect(rowIds(table)).toEqual(storesOf(HOME_MARKET));
    expect(kpiLabels("Key figures")).toEqual(["sales", "goalPace", "stores"]);
    expect(screen.getByRole("columnheader", { name: "This month against the prior year" })).toBeDefined();
    // The store column starts wide enough for the longest store name.
    expect(screen.getByRole("columnheader", { name: "Store, Sort" }).style.width).toBe(`${String(STORE_COLUMN_WIDTH)}px`);
    const total = table.querySelector('tr[data-slot="data-table-total-row"]');
    expect(total?.textContent).toMatch(/Grand total/u);
    expect(total?.textContent).toMatch(/RM/u);
    expect(await pageViolations()).toEqual([]);
  });

  it("opens a market's rail to show its stores, and closes the home market's", async () => {
    await renderOver(storedApi(STORE_KPI_DATASET), <DataTableScenario16Example />);
    const table = tableNamed("Store KPI board");
    const [, second] = marketsBySales();
    fireEvent.click(within(table).getByRole("button", { name: `Expand Country: ${second ?? ""}` }));
    await settle((): void => {
      expect(rowIds(table)).toEqual([...storesOf(HOME_MARKET), ...storesOf(second ?? "")]);
    });
    fireEvent.click(within(table).getByRole("button", { name: `Collapse Country: ${HOME_MARKET}` }));
    await settle((): void => {
      expect(rowIds(table)).toEqual(storesOf(second ?? ""));
    });
  });

  it("opens every rail with Expand all", async () => {
    await renderOver(storedApi(STORE_KPI_DATASET), <DataTableScenario16Example />);
    const table = tableNamed("Store KPI board");
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    await settle((): void => {
      expect(rowIds(table)).toHaveLength(STORE_KPI_ROWS.length);
    });
  });

  it("reads the months in order, skips a month the record lacks, and tones formats and pace", () => {
    expect(salesMaxRinggit(new Map())).toBe(0);
    expect(monthlySeries({ "2026-02": 2, "2026-01": -1 }, ["2026-01", "2026-02", "2026-03"])).toEqual([-1, 2]);
    expect(formatTone("Mall")).toBe("blue");
    expect(formatTone("Kiosk")).toBe("secondary");
    expect(paceTone(70)).toBe("danger");
    expect(paceTone(92)).toBe("warning");
    expect(paceTone(100)).toBe("success");
  });
});
