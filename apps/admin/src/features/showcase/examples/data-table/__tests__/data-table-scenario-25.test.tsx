// @vitest-environment jsdom
import { BRAND_SCORECARD_BRANDS, BrandScorecardRowSchema } from "@repo/contracts/showcase";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  BRAND_DATASET,
  brandName,
  DataTableScenario25Example,
  heatTone,
  metricLabel,
  rowRange,
} from "@/features/showcase/examples/data-table/data-table-scenario-25";

import { bodyCell, kpiLabels, pageViolations, rowIds, tableNamed, useScenarioHarness } from "./data-table-scenario-16-30-harness";
import { expectOpeningQuery, renderOver, settle, storedApi, storedRows } from "./data-table-scenario-api";

useScenarioHarness();

/** The ten metric rows the API stores. */
const BRAND_ROWS = storedRows(BRAND_DATASET, BrandScorecardRowSchema);

describe("scenario 25, Brand Scorecard", () => {
  it("asks the API for the ten metrics and draws them against the eight brands, each cell a heat tint and a range band", async () => {
    const api = storedApi(BRAND_DATASET);
    await renderOver(api, <DataTableScenario25Example />);
    expectOpeningQuery(api, BRAND_DATASET, []);
    const table = tableNamed("Brand scorecard");
    expect(rowIds(table)).toEqual(BRAND_ROWS.map((row) => row.id));
    const [first] = BRAND_ROWS;
    const [brand] = BRAND_SCORECARD_BRANDS;
    const cell = bodyCell(table, first?.id ?? "", brand?.id ?? "");
    expect(cell.querySelector('[data-slot="cell-heatmap"]')).not.toBeNull();
    expect(cell.querySelector('[data-slot^="cell-sparkline"]')).not.toBeNull();
    expect(bodyCell(table, first?.id ?? "", "metric").getAttribute("data-pinned")).toBe("start");
    expect(bodyCell(table, first?.id ?? "", "leader").textContent).toBe(brandName(first?.leader ?? ""));
    expect(screen.getByRole("columnheader", { name: brand?.name ?? "" })).toBeDefined();
    expect(kpiLabels("Brand scorecard key figures")).toEqual(["metrics", "mostLeads"]);
    const revenue = BRAND_ROWS.find((row) => row.format === "currency");
    expect(bodyCell(table, revenue?.id ?? "", "metric").textContent).toContain("Revenue (RM)");
    expect(bodyCell(table, revenue?.id ?? "", "portfolioAverage").textContent).toMatch(/RM/u);
    expect(await pageViolations()).toEqual([]);
  });

  it("sorts the metrics by name when the Metric header is pressed", async () => {
    await renderOver(storedApi(BRAND_DATASET), <DataTableScenario25Example />);
    const table = tableNamed("Brand scorecard");
    fireEvent.click(within(table).getByRole("button", { name: /^Metric, Sort/u }));
    const byName = BRAND_ROWS.toSorted((left, right) => metricLabel(left).localeCompare(metricLabel(right)));
    await settle((): void => {
      expect(rowIds(table)).toEqual(byName.map((row) => row.id));
    });
  });

  it("tints by polarity, keeps a flat row's range open, and names an unknown brand by its id", () => {
    const higher = BRAND_ROWS.find((row) => row.polarity === "higher");
    const lower = BRAND_ROWS.find((row) => row.polarity === "lower");
    expect(higher === undefined ? null : heatTone(higher)).toBe("success");
    expect(lower === undefined ? null : heatTone(lower)).toBe("warning");
    expect(rowRange([4, 9, 2])).toEqual({ min: 2, max: 9 });
    expect(rowRange([5, 5])).toEqual({ min: 5, max: 6 });
    expect(brandName("nobody")).toBe("nobody");
  });
});
