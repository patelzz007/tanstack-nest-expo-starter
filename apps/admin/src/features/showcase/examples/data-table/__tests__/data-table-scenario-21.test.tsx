// @vitest-environment jsdom
import { SalesToTargetRowSchema } from "@repo/contracts/showcase";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  attainmentTile,
  attainmentTone,
  DataTableScenario21Example,
  monthTiles,
  SALES_TO_TARGET_DATASET,
} from "@/features/showcase/examples/data-table/data-table-scenario-21";

import { kpiLabels, pageViolations, rowIds, tableNamed, useScenarioHarness } from "./data-table-scenario-16-30-harness";
import { expectOpeningAnalytics, renderOver, settle, storedApi, storedRows } from "./data-table-scenario-api";

useScenarioHarness();

/** The territories the API stores. */
const SALES_TO_TARGET_ROWS = storedRows(SALES_TO_TARGET_DATASET, SalesToTargetRowSchema);

/** The regions in the rail's order (by name), each with its territories in the API's order: by id, which ends every order. */
function territoriesByRegion(): string[] {
  const regions = [...new Set(SALES_TO_TARGET_ROWS.map((row) => row.region))].toSorted();
  return regions.flatMap((region) =>
    SALES_TO_TARGET_ROWS.filter((row) => row.region === region)
      .map((row) => row.id)
      .toSorted(),
  );
}

describe("scenario 21, Sales to Target", () => {
  it("draws every stored territory under its region's rail, with a subtotal row per region and the pinned grand total", async () => {
    const api = storedApi(SALES_TO_TARGET_DATASET);
    await renderOver(api, <DataTableScenario21Example />);
    expectOpeningAnalytics(api, SALES_TO_TARGET_DATASET, ["region"]);
    const table = tableNamed("Sales to target");
    expect(rowIds(table)).toEqual(territoriesByRegion());
    const regions = new Set(SALES_TO_TARGET_ROWS.map((row) => row.region));
    expect(table.querySelectorAll('tr[data-slot="data-table-subtotal-row"]')).toHaveLength(regions.size);
    const total = table.querySelector('tr[data-slot="data-table-total-row"]');
    expect(total?.textContent).toMatch(/Grand total/u);
    expect(total?.closest("tfoot")?.className).toMatch(/sticky/u);
    for (const span of ["December", "Oct–Dec", "Year to date"]) {
      // A resizable column group's name ends with its resize handle's.
      expect(screen.getByRole("columnheader", { name: (name: string): boolean => name.startsWith(span) })).toBeDefined();
    }
    expect(kpiLabels("Key figures")).toEqual(["ytdActual", "ytdTarget", "ytdVariance", "ytdAttainment"]);
    expect(await pageViolations()).toEqual([]);
  });

  it("writes each missed variance in the danger tone, and nothing else in a record's row", async () => {
    await renderOver(storedApi(SALES_TO_TARGET_DATASET), <DataTableScenario21Example />);
    const table = tableNamed("Sales to target");
    for (const row of SALES_TO_TARGET_ROWS) {
      const misses = [row.monthVariance, row.quarterVariance, row.ytdVariance].filter((variance) => variance < 0).length;
      expect(table.querySelectorAll(`tr[data-row-id="${row.id}"] td[class*="text-destructive-foreground"]`)).toHaveLength(misses);
    }
  });

  it("closes a region's rail, keeping its subtotal row", async () => {
    await renderOver(storedApi(SALES_TO_TARGET_DATASET), <DataTableScenario21Example />);
    const table = tableNamed("Sales to target");
    const [first] = SALES_TO_TARGET_ROWS;
    fireEvent.click(within(table).getByRole("button", { name: `Collapse Region: ${first?.region ?? ""}` }));
    await settle((): void => {
      expect(rowIds(table)).not.toContain(first?.id);
    });
    await settle((): void => {
      expect(rowIds(table)).toHaveLength(SALES_TO_TARGET_ROWS.filter((row) => row.region !== first?.region).length);
    });
  });

  it("tells on target, close and below apart by words and fill, and skips a month the record lacks", () => {
    expect(attainmentTone(100)).toBe("success");
    expect(attainmentTone(95)).toBe("warning");
    expect(attainmentTone(80)).toBe("danger");
    expect(attainmentTile(104)).toEqual({ label: "On target", tone: "success", fill: "solid" });
    expect(attainmentTile(92)).toEqual({ label: "Within 10% of target", tone: "warning", fill: "soft" });
    expect(attainmentTile(60)).toEqual({ label: "Below target", tone: "danger", fill: "outline" });
    expect(monthTiles({ "2026-02": 80 }, ["2026-01", "2026-02"])).toEqual([attainmentTile(80)]);
  });
});
