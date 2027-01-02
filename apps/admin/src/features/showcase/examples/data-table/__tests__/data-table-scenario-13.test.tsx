// @vitest-environment jsdom
// Scenario 13, HR Scorecard, used: the KPIs grouped by their six groups with the average index on each group row, the
// strip of key figures, the off-track rows set in bold, a group that closes and opens, and the helpers; axe finds
// nothing serious.
import { HR_SCORECARD_GROUPS, type HrScorecardRow, HrScorecardRowSchema } from "@repo/contracts/showcase";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  HR_SCORECARD_DATASET,
  DataTableScenario13Example,
  latestOf,
  measuredAs,
  trendIsGood,
} from "@/features/showcase/examples/data-table/data-table-scenario-13";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";

const KPIS = storedRows(HR_SCORECARD_DATASET, HrScorecardRowSchema);

/** The KPI the dataset lists first, with its trend and polarity replaced. */
function kpiWith(changes: Partial<HrScorecardRow>): HrScorecardRow {
  const first = KPIS.at(0);
  if (first === undefined) throw new Error("no KPIs");
  return { ...first, ...changes };
}

/** The row of the grid that shows `kpi`. */
function rowOf(kpi: string): HTMLElement {
  const row = screen.getAllByRole("row").find((candidate): boolean => candidate.textContent.startsWith(kpi));
  if (row === undefined) throw new Error(`no row for ${kpi}`);
  return row;
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error");
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

describe("DataTableScenario13Example", () => {
  installJsdomUiShims();

  it("groups the KPIs by their six groups under the key figures, with no serious accessibility issue", async () => {
    await renderOver(storedApi(HR_SCORECARD_DATASET), <DataTableScenario13Example />);
    expect(screen.getByRole("treegrid", { name: "HR scorecard" })).toBeTruthy();
    const strip = screen.getByRole("region", { name: "Key figures of the HR scorecard" });
    expect(within(strip).getByText("Average index")).toBeTruthy();
    expect(within(strip).getByText("On track")).toBeTruthy();
    for (const group of HR_SCORECARD_GROUPS) {
      expect(screen.getByRole("rowheader", { name: new RegExp(`^Group: ${group}`) })).toBeTruthy();
    }
    for (const kpi of KPIS) {
      expect(rowOf(kpi.kpi)).toBeTruthy();
    }
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("sets the off-track KPIs in bold across the row, and no other", async () => {
    await renderOver(storedApi(HR_SCORECARD_DATASET), <DataTableScenario13Example />);
    const offTrack = KPIS.filter((kpi): boolean => kpi.index < 90);
    const onTrack = KPIS.filter((kpi): boolean => kpi.index >= 90);
    expect(offTrack.length).toBeGreaterThan(0);
    for (const kpi of offTrack) {
      expect(rowOf(kpi.kpi).className).toContain("font-");
    }
    for (const kpi of onTrack) {
      expect(rowOf(kpi.kpi).className).not.toContain("font-");
    }
  });

  it("closes a group from its row and opens it again", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(HR_SCORECARD_DATASET), <DataTableScenario13Example />);
    const group = HR_SCORECARD_GROUPS.at(0) ?? "";
    const first = KPIS.find((kpi): boolean => kpi.group === group);
    if (first === undefined) throw new Error("no KPI in the first group");
    await user.click(screen.getByRole("button", { name: `Collapse Group: ${group}` }));
    expect(screen.queryAllByRole("row").some((row): boolean => row.textContent.startsWith(first.kpi))).toBe(false);
    await user.click(screen.getByRole("button", { name: `Expand Group: ${group}` }));
    expect(rowOf(first.kpi)).toBeTruthy();
  });

  it("says how each KPI is measured, which way its trend went, and passes the strip only formats it writes", () => {
    expect(measuredAs(kpiWith({ unit: "days", polarity: "lower" }))).toBe("Days, lower is better");
    expect(measuredAs(kpiWith({ unit: "percent", polarity: "higher" }))).toBe("%, higher is better");
    const rising = Array.from({ length: 12 }, (_, at): number => at + 1);
    const falling = rising.toReversed();
    expect(trendIsGood(kpiWith({ polarity: "higher", trend: rising }))).toBe(true);
    expect(trendIsGood(kpiWith({ polarity: "higher", trend: falling }))).toBe(false);
    expect(trendIsGood(kpiWith({ polarity: "lower", trend: falling }))).toBe(true);
    expect(trendIsGood(kpiWith({ polarity: "lower", trend: rising }))).toBe(false);
    expect(trendIsGood(kpiWith({ polarity: "higher", trend: [] }))).toBe(true);

    expect(latestOf([])).toBe(0);
    expect(latestOf([1, 2, 3])).toBe(3);
  });
});
