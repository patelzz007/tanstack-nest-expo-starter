// @vitest-environment jsdom
import { VendorSlaRowSchema } from "@repo/contracts/showcase";
import { toastMessage } from "@repo/ui/components/toast";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type { ShowcaseGroupFigures } from "@/features/showcase/application/showcase-dataset-source";
import {
  DataTableScenario30Example,
  trendTone,
  VENDOR_SLA_DATASET,
  vendorKpis,
} from "@/features/showcase/examples/data-table/data-table-scenario-30";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpiLabels, kpiTile, pageViolations, rowIds, tableNamed, useScenarioHarness } from "./data-table-scenario-16-30-harness";
import { renderOver, settle, storedApi, storedDataset, storedRows } from "./data-table-scenario-api";

useScenarioHarness();

/** The thirty SLA rows the API stores. */
const VENDOR_SLA_ROWS = storedRows(VENDOR_SLA_DATASET, VendorSlaRowSchema);

afterEach((): void => {
  vi.restoreAllMocks();
});

/** The SLAs area by area (by name), the furthest under target first inside each. */
function slasByArea(): string[] {
  const areas = [...new Set(VENDOR_SLA_ROWS.map((row) => row.area))].toSorted();
  return areas.flatMap((area) =>
    VENDOR_SLA_ROWS.filter((row) => row.area === area)
      .toSorted((left, right) => left.gapToTarget - right.gapToTarget)
      .map((row) => row.id),
  );
}

/** The row of an SLA. */
function slaRow(table: HTMLElement, id: string): HTMLElement {
  const found = table.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
  if (found === null) throw new Error(`No SLA ${id}`);
  return found;
}

describe("scenario 30, Vendor SLA Scorecard", () => {
  it("sections the SLAs the API stores by area, the furthest under target first, with the grand total", async () => {
    const api = storedApi(VENDOR_SLA_DATASET);
    await renderOver(api, <DataTableScenario30Example />);
    // The key figures' count of cure notices asks first, by standing; the table asks by area.
    expect(api.asked).toEqual([]);
    const levels = api.analyses.map(({ request }) => (request.kind === "groups" ? request.levels.map(({ field }) => field) : []));
    expect(levels).toContainEqual(["status"]);
    expect(levels).toContainEqual(["area"]);
    const table = tableNamed("Vendor SLA scorecard");
    expect(rowIds(table)).toEqual(slasByArea());
    expect(table.querySelectorAll('tr[data-slot="data-table-group-row"]')).toHaveLength(5);
    expect(table.querySelector('tr[data-slot="data-table-total-row"]')?.textContent).toMatch(/RM/u);
    // A resizable column group's name ends with its resize handle's.
    expect(screen.getByRole("columnheader", { name: /^The last twelve months/u })).toBeDefined();
    expect(kpiLabels("Key figures")).toEqual(["credits", "cureNotices", "claims", "attainment"]);
    expect(await pageViolations()).toEqual([]);
  });

  it("tints the rows on a cure notice or a watch, and leaves compliant rows plain", async () => {
    await renderOver(storedApi(VENDOR_SLA_DATASET), <DataTableScenario30Example />);
    const table = tableNamed("Vendor SLA scorecard");
    for (const row of VENDOR_SLA_ROWS) {
      const classes = slaRow(table, row.id).className;
      if (row.status === "cure notice") expect(classes).toMatch(/destructive/u);
      if (row.status === "watch") expect(classes).toMatch(/warning/u);
      if (row.status === "compliant") expect(classes).not.toMatch(/destructive|warning/u);
    }
  });

  it("opens a claim: the row's count and the open-claims figure go up, the API is told, and the status line says so", async () => {
    const info = vi.spyOn(toastMessage, "info");
    const api = storedApi(VENDOR_SLA_DATASET);
    await renderOver(api, <DataTableScenario30Example />);
    const table = tableNamed("Vendor SLA scorecard");
    const compliant = VENDOR_SLA_ROWS.find((row) => row.status !== "cure notice");
    const claims = VENDOR_SLA_ROWS.reduce((sum, row) => sum + row.claimsOpen, 0);
    fireEvent.click(within(slaRow(table, compliant?.id ?? "")).getByRole("button", { name: "Open claim" }));
    await settle((): void => {
      expect(kpiTile("claims").textContent).toContain(String(claims + 1));
    });
    await settle((): void => {
      expect(
        screen.getByText(
          `Claim opened against ${compliant?.vendor ?? ""} for ${compliant?.area.toLowerCase() ?? ""} at ${compliant?.site ?? ""}.`,
        ),
      ).toBeDefined();
    });
    await settle((): void => {
      expect(info).toHaveBeenCalledOnce();
    });
    await settle((): void => {
      expect(api.changes).toEqual([
        {
          datasetId: VENDOR_SLA_DATASET,
          rowId: compliant?.id ?? "",
          change: { changes: { claimsOpen: (compliant?.claimsOpen ?? 0) + 1 }, version: null },
        },
      ]);
    });
  });

  it("issues a cure notice once, then offers only the claim", async () => {
    const warning = vi.spyOn(toastMessage, "warning");
    vi.spyOn(toastMessage, "info");
    await renderOver(storedApi(VENDOR_SLA_DATASET), <DataTableScenario30Example />);
    const table = tableNamed("Vendor SLA scorecard");
    const breached = VENDOR_SLA_ROWS.find((row) => row.status === "cure notice");
    if (breached === undefined) throw new Error("The seeded scorecard has no SLA on a cure notice");
    fireEvent.click(within(slaRow(table, breached.id)).getByRole("button", { name: "Issue cure notice" }));
    await settle((): void => {
      expect(warning).toHaveBeenCalledOnce();
    });
    await settle((): void => {
      expect(within(slaRow(table, breached.id)).queryByRole("button", { name: "Issue cure notice" })).toBeNull();
    });
    await act(async () => {
      fireEvent.click(within(slaRow(table, breached.id)).getByRole("button", { name: "Open claim" }));
    });
    await settle((): void => {
      expect(screen.getByText(/^Claim opened against/u)).toBeDefined();
    });
  });

  it("counts the cure notices from the API's standings, none when no group holds them", () => {
    const kpis = showcaseKpisOf(storedDataset(VENDOR_SLA_DATASET).meta.kpis);
    const notices = (standings: ReadonlyMap<string, ShowcaseGroupFigures>): number | undefined =>
      vendorKpis(kpis, new Map(), standings).find((kpi) => kpi.id === "cureNotices")?.value.current;
    expect(notices(new Map([["cure notice", { rowCount: 3, figures: new Map() }]]))).toBe(3);
    expect(notices(new Map())).toBe(0);
  });

  it("draws a trend ending under target in the danger tone", () => {
    const [first] = VENDOR_SLA_ROWS;
    if (first === undefined) throw new Error("No SLAs");
    expect(trendTone({ ...first, gapToTarget: -0.5 })).toBe("danger");
    expect(trendTone({ ...first, gapToTarget: 0 })).toBe("success");
  });
});
