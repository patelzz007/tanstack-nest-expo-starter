// @vitest-environment jsdom
// Scenario 3, Campaign Target Review, used: the key figures, the channel bands with their sums and the grand total, a
// band collapsed and opened again, the best campaigns first in each band, the attainment tints, the variance chart,
// and axe finds nothing serious.
import { type CampaignTargetRow, CampaignTargetRowSchema } from "@repo/contracts/showcase";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  CAMPAIGN_TARGET_DATASET,
  DataTableScenario03Example,
  varianceScaleOf,
} from "@/features/showcase/examples/data-table/data-table-scenario-03";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";

const CAMPAIGNS = storedRows(CAMPAIGN_TARGET_DATASET, CampaignTargetRowSchema);

/** The campaigns of one channel, furthest ahead of target first. */
function bandOf(channel: string): readonly CampaignTargetRow[] {
  return CAMPAIGNS.filter((campaign) => campaign.channel === channel).toSorted(
    (left, right) => right.variancePercent - left.variancePercent,
  );
}

/** The body row of a campaign, or null when it is not drawn. */
function rowOf(id: string): Element | null {
  return document.querySelector(`tr[data-row-id="${id}"]`);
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

describe("DataTableScenario03Example", () => {
  installJsdomUiShims();

  it("draws the key figures, a band per channel and the grand total, with no serious accessibility issue", async () => {
    await renderOver(storedApi(CAMPAIGN_TARGET_DATASET), <DataTableScenario03Example />);
    expect(screen.getByRole("treegrid", { name: "Campaigns against target" })).toBeTruthy();
    const figures = screen.getByRole("region", { name: "Key figures" });
    for (const label of ["Actual", "Target", "Variance", "Attainment"]) expect(within(figures).getByText(label)).toBeTruthy();
    for (const channel of ["Search", "Social", "Retail media", "Display", "Out of home"]) {
      expect(screen.getByRole("rowheader", { name: new RegExp(`Channel: ${channel}`, "u") })).toBeTruthy();
    }
    expect(screen.getByRole("rowheader", { name: /^Grand total/u })).toBeTruthy();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("collapses a band and opens it again", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(CAMPAIGN_TARGET_DATASET), <DataTableScenario03Example />);
    const search = bandOf("Search");
    expect(rowOf(search.at(0)?.id ?? "")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Collapse Channel: Search" }));
    await waitFor((): void => {
      expect(rowOf(search.at(0)?.id ?? "")).toBeNull();
    });
    await user.click(screen.getByRole("button", { name: "Expand Channel: Search" }));
    await waitFor((): void => {
      expect(rowOf(search.at(0)?.id ?? "")).not.toBeNull();
    });
  });

  it("puts the campaigns furthest ahead of target first in each band", async () => {
    await renderOver(storedApi(CAMPAIGN_TARGET_DATASET), <DataTableScenario03Example />);
    const social = bandOf("Social");
    const drawn = screen
      .getAllByRole("row")
      .map((row) => row.getAttribute("data-row-id"))
      .filter((id) => social.some((campaign) => campaign.id === id));
    expect(drawn).toEqual(social.map((campaign) => campaign.id));
  });

  it("tints an attainment well short of target, and one well past it", async () => {
    await renderOver(storedApi(CAMPAIGN_TARGET_DATASET), <DataTableScenario03Example />);
    const short = CAMPAIGNS.find((campaign) => campaign.attainment < 90);
    const ahead = CAMPAIGNS.find((campaign) => campaign.attainment >= 110);
    const lastCell = (id: string): string => rowOf(id)?.querySelector("td:last-child")?.className ?? "";
    expect(lastCell(short?.id ?? "")).toContain("text-destructive-foreground");
    expect(lastCell(ahead?.id ?? "")).toContain("text-success-foreground");
  });

  it("opens the chart of the variance by channel", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(CAMPAIGN_TARGET_DATASET), <DataTableScenario03Example />);
    await user.click(screen.getByRole("button", { name: "Show chart" }));
    expect(await screen.findByRole("button", { name: "Hide chart" })).toBeTruthy();
  });
});

describe("the variance scale", () => {
  it("is the widest variance either side of zero", () => {
    expect(
      varianceScaleOf(
        new Map([
          ["variancePercent:min", -30],
          ["variancePercent:max", 12],
        ]),
      ),
    ).toBe(30);
    expect(varianceScaleOf(new Map([["variancePercent:max", 0.5]]))).toBe(1);
  });
});
