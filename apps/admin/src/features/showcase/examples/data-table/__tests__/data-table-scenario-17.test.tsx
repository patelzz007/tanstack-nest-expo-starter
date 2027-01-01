// @vitest-environment jsdom
import { SupportScorecardRowSchema } from "@repo/contracts/showcase";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  DataTableScenario17Example,
  qaTone,
  slaBadge,
  SUPPORT_DATASET,
  supportPanelOf,
  teamTone,
  timeTone,
} from "@/features/showcase/examples/data-table/data-table-scenario-17";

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

/** The 32 agents the API stores. */
const SUPPORT_ROWS = storedRows(SUPPORT_DATASET, SupportScorecardRowSchema);

/** The agents, lowest QA score first, as the scorecard opens. */
const LOWEST_QA_FIRST = SUPPORT_ROWS.toSorted((left, right) => left.qaScore - right.qaScore);

describe("scenario 17, Support Scorecard", () => {
  it("asks the API for the 32 agents, lowest QA first, with their SLA in words, under four key figures", async () => {
    const api = storedApi(SUPPORT_DATASET);
    await renderOver(api, <DataTableScenario17Example />);
    expectOpeningQuery(api, SUPPORT_DATASET, [{ field: "qaScore", direction: "asc", nulls: "last" }]);
    const table = tableNamed("Support scorecard");
    expect(rowIds(table)).toEqual(LOWEST_QA_FIRST.map((row) => row.id));
    const breached = SUPPORT_ROWS.find((row) => row.sla === "breached");
    const met = SUPPORT_ROWS.find((row) => row.sla === "met");
    expect(bodyCell(table, breached?.id ?? "", "sla").textContent).toBe("Breached");
    expect(bodyCell(table, met?.id ?? "", "sla").textContent).toBe("Met");
    expect(bodyCell(table, met?.id ?? "", "agent").getAttribute("data-pinned")).toBe("start");
    expect(kpiLabels("Support key figures")).toEqual(["tickets", "csat", "qa", "breaches"]);
    expect(kpiTile("csat").textContent).toMatch(/%/u);
    expect(screen.getByRole("columnheader", { name: "Against target" })).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("sorts by tickets, most first, when its header is pressed", async () => {
    await renderOver(storedApi(SUPPORT_DATASET), <DataTableScenario17Example />);
    const table = tableNamed("Support scorecard");
    fireEvent.click(within(table).getByRole("button", { name: /^Tickets/u }));
    await settle((): void => {
      expect(rowIds(table)).toEqual(SUPPORT_ROWS.toSorted((left, right) => right.tickets - left.tickets).map((row) => row.id));
    });
  });

  it("opens an agent's detail panel with the QA score of each channel and the coaching note", async () => {
    await renderOver(storedApi(SUPPORT_DATASET), <DataTableScenario17Example />);
    const [first] = LOWEST_QA_FIRST;
    fireEvent.click(screen.getByRole("button", { name: `Show details for ${first?.agent ?? ""}` }));
    const panel = screen.getByRole("region", { name: `Details for ${first?.agent ?? ""}` });
    await settle((): void => {
      expect(within(panel).getByRole("heading", { name: "QA score by channel" })).toBeDefined();
    });
    await settle((): void => {
      expect(within(panel).getAllByRole("definition")).toHaveLength(first?.qaByChannel.length ?? 0);
    });
    await settle((): void => {
      expect(panel.textContent).toContain(first?.coaching ?? "");
    });
    expect(await pageViolations()).toEqual([]);
  });

  it("tones the times, the QA score, the teams and the SLA by rule", () => {
    expect(timeTone(20, 30)).toBe("success");
    expect(timeTone(40, 30)).toBe("warning");
    expect(timeTone(50, 30)).toBe("danger");
    expect(qaTone(90)).toBe("success");
    expect(qaTone(80)).toBe("warning");
    expect(qaTone(60)).toBe("danger");
    expect(teamTone("Billing")).toBe("blue");
    expect(teamTone("Nobody")).toBe("secondary");
    expect(slaBadge("met")).toEqual({ label: "Met", variant: "success-light" });
    expect(slaBadge("breached")).toEqual({ label: "Breached", variant: "destructive-light" });
    expect(supportPanelOf("nobody")).toBeNull();
  });
});
