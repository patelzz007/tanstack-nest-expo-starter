// @vitest-environment jsdom
// Scenario 1, Ad Campaign Performance, used: the band of key figures follows the search, a chart column sorts by its
// number, the filter builder narrows the campaigns (a chip then removes the condition), the Export menu writes the
// page, a row's menu pauses, duplicates and deletes a campaign (with Undo), the side sheet opens its three tabs, and
// axe finds nothing serious.
import { type AdCampaignRow, AdCampaignRowSchema } from "@repo/contracts/showcase";
import type { GridCommandPort, GridRowActionCommand } from "@repo/ui/components/data-table";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  AD_CAMPAIGN_DATASET,
  type CampaignCommand,
  campaignWrites,
  DataTableScenario01Example,
  deleteCampaign,
  withCampaign,
} from "@/features/showcase/examples/data-table/data-table-scenario-01";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";
import { addBuilderCondition, csvLines, exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

const CAMPAIGNS = storedRows(AD_CAMPAIGN_DATASET, AdCampaignRowSchema);

/** The first campaign of the list, which every test reads. */
function firstCampaign(): AdCampaignRow {
  const first = CAMPAIGNS.at(0);
  if (first === undefined) throw new Error("no campaigns");
  return first;
}

/** The figure a KPI card of the band shows. */
function figure(id: string): string {
  const card = document.querySelector(`[data-kpi-id="${id}"]`);
  if (card === null) throw new Error(`no KPI ${id}`);
  return card.textContent;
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

describe("DataTableScenario01Example", () => {
  installJsdomUiShims();

  it("draws the campaigns with the key figures of every one, and no serious accessibility issue", async () => {
    await renderOver(storedApi(AD_CAMPAIGN_DATASET), <DataTableScenario01Example />);
    expect(screen.getByRole("grid", { name: "Ad campaigns" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Key figures of the campaigns shown" })).toBeTruthy();
    expect([...document.querySelectorAll("[data-kpi-id]")].map((card) => card.getAttribute("data-kpi-id"))).toEqual([
      "spend",
      "revenue",
      "conversions",
      "roas",
    ]);
    expect(figure("conversions")).toContain(CAMPAIGNS.reduce((sum, row) => sum + row.conversions, 0).toLocaleString("en-MY"));
    expect(figure("roas")).toContain("Target");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("rolls the band up over the campaigns the search leaves", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(AD_CAMPAIGN_DATASET), <DataTableScenario01Example />);
    const product = firstCampaign().name.split(" · ").at(0) ?? "";
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), product);
    const matching = CAMPAIGNS.filter((row) => row.name.includes(product));
    expect(matching.length).toBeLessThan(CAMPAIGNS.length);
    await waitFor((): void => {
      expect(figure("conversions")).toContain(matching.reduce((sum, row) => sum + row.conversions, 0).toLocaleString("en-MY"));
    });
  });

  it("narrows the campaigns to one status in the filter builder, and a chip takes the condition off", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(AD_CAMPAIGN_DATASET), <DataTableScenario01Example />);
    await addBuilderCondition(user, { column: "Status", operator: "is any of", ticks: ["Paused"] });
    const paused = CAMPAIGNS.filter((row) => row.status === "paused");
    await waitFor((): void => {
      expect(figure("conversions")).toContain(paused.reduce((sum, row) => sum + row.conversions, 0).toLocaleString("en-MY"));
    });
    expect(screen.getByRole("button", { name: "Filter (1)" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Remove filter: Status is any of Paused" }));
    await waitFor((): void => {
      expect(figure("conversions")).toContain(CAMPAIGNS.reduce((sum, row) => sum + row.conversions, 0).toLocaleString("en-MY"));
    });
  });

  it("exports the page shown as CSV, one line per campaign under the headers", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderOver(storedApi(AD_CAMPAIGN_DATASET), <DataTableScenario01Example exportSink={sink} />);
    const { file, message } = await exportFile(user, sink, "CSV");
    expect(file?.name).toBe("Ad campaigns.csv");
    expect(file?.mediaType).toMatch(/^text\/csv/u);
    expect(message).toBe("Saved Ad campaigns.csv with 10 rows.");
    const [header, ...lines] = csvLines(file);
    expect(header).toContain("Campaign,Channel,Status");
    expect(lines).toHaveLength(10);
  });

  it("sorts the conversions chart by the total behind it", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(AD_CAMPAIGN_DATASET), <DataTableScenario01Example />);
    const header = screen.getByRole("columnheader", { name: /Conversions, 30 days/u });
    await user.click(within(header).getByRole("button", { name: /^Conversions, 30 days/u }));
    await waitFor((): void => {
      expect(header.getAttribute("aria-sort")).toBe("descending");
    });
    const most = CAMPAIGNS.toSorted((left, right) => right.conversions - left.conversions).at(0);
    const [, firstBodyRow] = screen.getAllByRole("row");
    expect(firstBodyRow?.textContent).toContain(most?.name ?? "");
  });

  it("pauses a campaign from its menu, then deletes it and puts it back with Undo", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(AD_CAMPAIGN_DATASET), <DataTableScenario01Example />);
    const top = CAMPAIGNS.toSorted((left, right) => right.revenue - left.revenue).at(0);
    if (top === undefined) throw new Error("no campaigns");
    await user.click(screen.getByRole("button", { name: `Actions for ${top.name}` }));
    const menu = await screen.findByRole("menu");
    const toggle = top.status === "active" ? "Pause" : "Resume";
    await user.click(within(menu).getByRole("menuitem", { name: toggle }));
    await waitFor((): void => {
      expect(document.querySelector(`tr[data-row-id="${top.id}"]`)?.textContent).toContain(
        top.status === "active" ? "Paused" : "Active",
      );
    });

    await user.click(screen.getByRole("button", { name: `Actions for ${top.name}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Delete" }));
    await waitFor((): void => {
      expect(document.querySelector(`tr[data-row-id="${top.id}"]`)).toBeNull();
    });
    expect(screen.getByText(`${top.name} deleted.`)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor((): void => {
      expect(document.querySelector(`tr[data-row-id="${top.id}"]`)).not.toBeNull();
    });
  });

  it("duplicates a campaign as a draft", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(AD_CAMPAIGN_DATASET), <DataTableScenario01Example />);
    const top = CAMPAIGNS.toSorted((left, right) => right.revenue - left.revenue).at(0);
    if (top === undefined) throw new Error("no campaigns");
    await user.click(screen.getByRole("button", { name: `Actions for ${top.name}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Duplicate as draft" }));
    await waitFor((): void => {
      expect(document.querySelector(`tr[data-row-id="${top.id}-copy-1"]`)?.textContent).toContain("Draft");
    });
  });

  it("opens a campaign in the side sheet and steps through its three tabs", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(AD_CAMPAIGN_DATASET), <DataTableScenario01Example />);
    const top = CAMPAIGNS.toSorted((left, right) => right.revenue - left.revenue).at(0);
    if (top === undefined) throw new Error("no campaigns");
    await user.click(screen.getByRole("button", { name: `Open ${top.name}` }));
    const dialog = await screen.findByRole("dialog", { name: top.name });
    expect(within(dialog).getByRole("region", { name: /conversions$/u })).toBeTruthy();
    await user.click(within(dialog).getByRole("tab", { name: "Spend" }));
    expect(within(dialog).getByText("Spend, 30 days")).toBeTruthy();
    await user.click(within(dialog).getByRole("tab", { name: "Audiences" }));
    const segment = top.audiences.at(0)?.segment ?? "";
    expect(within(dialog).getByText(segment)).toBeTruthy();
    expect(await accessibilityViolations(dialog)).toEqual([]);
  });
});

describe("the campaign changes", () => {
  it("write a pause or resume as the status, a duplicate as a copy, a delete as a removal and its Undo as a restore", () => {
    /** A row action's command on row r1. */
    const command = (actionId: string): GridRowActionCommand => ({ type: "row.action", commandId: "c1", rowId: "r1", actionId });
    const datasetId = AD_CAMPAIGN_DATASET;
    expect(campaignWrites(command("pause"))).toEqual([{ datasetId, rowId: "r1", changes: { status: "paused" }, version: null }]);
    expect(campaignWrites(command("resume"))).toEqual([{ datasetId, rowId: "r1", changes: { status: "active" }, version: null }]);
    expect(campaignWrites(command("archive"))).toBeNull();
    expect(campaignWrites({ type: "duplicate-campaign", commandId: "c2", rowId: "r1", name: "Raya" })).toEqual([
      { kind: "copy", datasetId, rowId: "r1", changes: { name: "Raya (copy)", status: "draft" } },
    ]);
    expect(campaignWrites({ type: "delete-campaign", commandId: "c3", rowId: "r1" })).toEqual([
      { kind: "remove", datasetId, rowId: "r1", version: null },
    ]);
    expect(campaignWrites({ type: "restore-campaign", commandId: "c4", rowId: "r1" })).toEqual([
      { kind: "restore", datasetId, rowId: "r1" },
    ]);
  });

  it("act only on a row that holds a campaign, and tell of a delete only once it went through", async () => {
    const act = vi.fn();
    withCampaign({ original: { id: "not a campaign" } }, act);
    expect(act).not.toHaveBeenCalled();
    withCampaign({ original: firstCampaign() }, act);
    expect(act).toHaveBeenCalledWith(firstCampaign());

    const onDeleted = vi.fn();
    const refusing: GridCommandPort<CampaignCommand> = {
      execute: async (sent) => ({ kind: "rejected", commandId: sent.commandId, reason: "No", issues: [] }),
    };
    await deleteCampaign(refusing, firstCampaign(), onDeleted);
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
