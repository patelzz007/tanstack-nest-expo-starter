// @vitest-environment jsdom
// The analytics recipes on the new DataTable, part two: anomaly investigation, the plan comparison, live status,
// deployments and logs. Each draws its sample, does what its features turn on, passes an axe scan and logs nothing.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  anomalyOf,
  DataTableRecipeAnomalyInvestigation,
  deviationOf,
  FINANCE,
  OPERATIONS,
  rangeBarName,
} from "@/features/showcase/examples/data-table/data-table-recipe-anomaly-investigation";
import {
  comparisonColumns,
  DataTableRecipeComparison,
  FEATURE_ROWS,
  HIGHLIGHT_CLASS,
  RECOMMENDED_PLAN,
} from "@/features/showcase/examples/data-table/data-table-recipe-comparison";
import {
  DataTableRecipeDeployments,
  DEPLOYMENTS,
  deploymentName,
  formatDuration,
} from "@/features/showcase/examples/data-table/data-table-recipe-deployments";
import {
  DataTableRecipeLiveStatus,
  healthFor,
  INITIAL_PROBES,
  nextProbes,
  PROBE_INTERVAL_MS,
} from "@/features/showcase/examples/data-table/data-table-recipe-live-status";
import {
  cycle,
  DataTableRecipeLogs,
  LOGS,
  logPanelTitle,
  logSheetContent,
  logSheetTitle,
} from "@/features/showcase/examples/data-table/data-table-recipe-logs";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  vi.useRealTimers();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** The body row of the record `id`. */
function rowOf(id: string): HTMLElement {
  const row = document.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
  if (row === null) throw new Error(`no row ${id}`);
  return row;
}

/** The cell of the record `id` in the column `columnId`. */
function cellOf(id: string, columnId: string): HTMLElement {
  const cell = rowOf(id).querySelector<HTMLElement>(`td[data-column-id="${columnId}"]`);
  if (cell === null) throw new Error(`no cell ${id} / ${columnId}`);
  return cell;
}

/** The options of the multi-select filter named `name`, each as its name reads with its count ("Ready (3)"). */
async function filterOptions(user: ReturnType<typeof userEvent.setup>, name: string): Promise<readonly string[]> {
  await user.click(screen.getByRole("button", { name }));
  const dialog = await screen.findByRole("dialog");
  const options = [...dialog.querySelectorAll('[data-slot="data-table-filter-option"]')].map(
    (option) => option.getAttribute("aria-label") ?? option.textContent,
  );
  await user.keyboard("{Escape}");
  return options;
}

/** The record ids of the body rows, in the order shown. */
function rowIds(): readonly string[] {
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row): string => row.getAttribute("data-row-id") ?? "");
}

const RECIPES: readonly (readonly [string, () => React.JSX.Element])[] = [
  ["anomaly investigation", DataTableRecipeAnomalyInvestigation],
  ["comparison", DataTableRecipeComparison],
  ["live status", DataTableRecipeLiveStatus],
  ["deployments", DataTableRecipeDeployments],
  ["logs", DataTableRecipeLogs],
];

describe("the analytics recipes, part two", () => {
  it.each(RECIPES)("the %s recipe has no serious accessibility problem", async (_name, Recipe): Promise<void> => {
    const { container } = render(<Recipe />, { wrapper: UiKitTestProviders });

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTableRecipeAnomalyInvestigation", () => {
  it("names each band and dot in words, and pills the level", () => {
    render(<DataTableRecipeAnomalyInvestigation />, { wrapper: UiKitTestProviders });

    expect(screen.getByRole("img", { name: "Expected 180 to 260, observed 410" })).toBeTruthy();
    expect(cellOf("op-1", "deviation").textContent).toBe("Above range");
    expect(cellOf("op-3", "deviation").textContent).toBe("Below range");
    expect(cellOf("op-2", "observed").textContent).toBe("7");
  });

  it("sorts the furthest outliers first from the status header", () => {
    render(<DataTableRecipeAnomalyInvestigation />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: /Status/u }));

    expect(rowIds()).toEqual(["op-1", "op-3", "op-2", "op-4"]);
  });

  it("switches to the finance data set from the heading, and ignores an empty pick", () => {
    render(<DataTableRecipeAnomalyInvestigation />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: "Finance" }));
    expect(rowIds()).toEqual(FINANCE.map((row) => row.id));
    // Pressing the chosen set again would leave nothing chosen: the set stays.
    fireEvent.click(screen.getByRole("button", { name: "Finance" }));
    expect(rowIds()).toEqual(FINANCE.map((row) => row.id));
  });

  it("places an observation against its band and measures how far out it is", () => {
    const [latency, errors, queue] = OPERATIONS;
    if (latency === undefined || errors === undefined || queue === undefined) throw new Error("the sample has rows");

    expect([anomalyOf(latency), anomalyOf(errors), anomalyOf(queue)]).toEqual(["above", "normal", "below"]);
    expect(deviationOf(latency)).toBeCloseTo((410 - 260) / (260 - 180));
    expect(deviationOf(errors)).toBe(0);
    expect(deviationOf(queue)).toBeCloseTo((40 - 18) / (120 - 40));
    expect(FINANCE.map(anomalyOf)).toEqual(["above", "normal", "normal", "below"]);
    expect(rangeBarName(queue)).toBe("Expected 40 to 120, observed 18");
  });
});

describe("DataTableRecipeComparison", () => {
  it("ticks and crosses each plan's features in words, and names the recommended plan", () => {
    const { container } = render(<DataTableRecipeComparison />, { wrapper: UiKitTestProviders });

    expect(within(cellOf("sso", "business")).getByText("Included")).toBeTruthy();
    expect(within(cellOf("sso", "starter")).getByText("Not included")).toBeTruthy();
    expect(cellOf("support", "enterprise").textContent).toBe("Dedicated manager");
    expect(screen.getByRole("columnheader", { name: /Business\s*Recommended/u })).toBeTruthy();
    expect(
      container.querySelector('[data-slot="data-table"]')?.closest(".\\[\\&_\\[data-column-id\\=business\\]\\]\\:bg-primary\\/8"),
    ).toBeTruthy();
  });

  it("drops and brings back a plan's column, and keeps at least one", () => {
    render(<DataTableRecipeComparison />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: "Starter" }));
    expect(screen.queryByRole("columnheader", { name: "Starter" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Starter" }));
    expect(screen.getByRole("columnheader", { name: "Starter" })).toBeTruthy();
    for (const plan of ["Starter", "Team", "Business", "Enterprise"]) {
      fireEvent.click(screen.getByRole("button", { name: plan }));
    }
    expect(screen.getByRole("columnheader", { name: "Enterprise" })).toBeTruthy();
  });

  it("builds one column per chosen plan after the feature column, and a class for each plan's tint", () => {
    expect(comparisonColumns(["team", "business"]).map((column) => column.id ?? "feature")).toEqual([
      "feature",
      "team",
      "business",
    ]);
    expect(HIGHLIGHT_CLASS[RECOMMENDED_PLAN]).toContain("data-column-id=business");
    expect(FEATURE_ROWS.length).toBeGreaterThan(0);
  });
});

describe("DataTableRecipeLiveStatus", () => {
  it("replaces the rows every interval while live, and stops when paused", () => {
    vi.useFakeTimers();
    render(<DataTableRecipeLiveStatus />, { wrapper: UiKitTestProviders });
    expect(cellOf("api", "health").textContent).toBe("Operational");
    expect(cellOf("api", "checks").textContent).toBe("0");

    act((): void => {
      vi.advanceTimersByTime(PROBE_INTERVAL_MS);
    });
    expect(cellOf("api", "checks").textContent).toBe("1");

    fireEvent.click(screen.getByRole("switch", { name: "Live" }));
    act((): void => {
      vi.advanceTimersByTime(PROBE_INTERVAL_MS * 3);
    });
    expect(cellOf("api", "checks").textContent).toBe("1");
  });

  it("sorts by a header as the numbers move", () => {
    render(<DataTableRecipeLiveStatus />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: /Latency/u }));

    expect(rowIds().at(0)).toBe("payments");
  });

  it("reads health from latency, and each tick gives a new, bounded latency and one more check", () => {
    expect([healthFor(100), healthFor(300), healthFor(500)]).toEqual(["up", "degraded", "down"]);
    const next = nextProbes(INITIAL_PROBES, 1);
    expect(next).not.toBe(INITIAL_PROBES);
    for (const probe of next) {
      expect(probe.checks).toBe(1);
      expect(probe.latencyMs).toBeGreaterThanOrEqual(30);
      expect(probe.latencyMs).toBeLessThanOrEqual(520);
      expect(probe.health).toBe(healthFor(probe.latencyMs));
    }
    expect(nextProbes(INITIAL_PROBES, 1)).toEqual(next);
  });
});

describe("DataTableRecipeDeployments", () => {
  it("names its table's section apart from the showcase section it sits in, so the landmarks stay unique", () => {
    render(
      <section aria-labelledby="deployments-title">
        <h2 id="deployments-title">Deployments</h2>
        <DataTableRecipeDeployments />
      </section>,
      { wrapper: UiKitTestProviders },
    );

    expect(screen.getAllByRole("region", { name: "Deployments" })).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Recent deployments" })).toBeTruthy();
  });

  it("draws the newest deployment first, with its status, environment and duration", () => {
    render(<DataTableRecipeDeployments />, { wrapper: UiKitTestProviders });

    expect(screen.getByRole("columnheader", { name: /Started/u }).getAttribute("aria-sort")).toBe("descending");
    const newestFirst = DEPLOYMENTS.toSorted((left, right) => right.startedAtEpochMs - left.startedAtEpochMs);
    expect(rowIds()).toEqual(newestFirst.map((deployment) => deployment.id));
    expect(cellOf("d-3", "state").textContent).toBe("Failed");
    expect(cellOf("d-1", "environment").textContent).toBe("Production");
  });

  it("searches the commit and the branch, but not the other columns", async () => {
    const user = userEvent.setup();
    render(<DataTableRecipeDeployments />, { wrapper: UiKitTestProviders });

    await user.type(screen.getByRole("searchbox"), "feat/");
    await waitFor(() => expect(rowIds().toSorted()).toEqual(["d-2", "d-5"]));
    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "production");
    await waitFor(() => expect(rowIds()).toEqual([]));
  });

  it("narrows by a status picked in its filter", async () => {
    const user = userEvent.setup();
    render(<DataTableRecipeDeployments />, { wrapper: UiKitTestProviders });

    await user.click(screen.getByRole("button", { name: "Status" }));
    await user.click(screen.getByRole("button", { name: /^Ready/u }));

    expect(rowIds().toSorted()).toEqual(["d-1", "d-4", "d-6"]);
  });

  it("counts each status among the deployments the search leaves", async () => {
    const user = userEvent.setup();
    render(<DataTableRecipeDeployments />, { wrapper: UiKitTestProviders });
    const counted = (): Promise<readonly string[]> => filterOptions(user, "Status");

    expect(await counted()).toContain(
      `Ready (${String(DEPLOYMENTS.filter((deployment) => deployment.state === "ready").length)})`,
    );
    await user.type(screen.getByRole("searchbox"), "feat/");
    await waitFor(() => expect(rowIds()).toHaveLength(2));
    // The search leaves one building and one queued deployment, and no ready one.
    const left = await counted();
    expect(left).toContain("Building (1)");
    expect(left).not.toContain("Ready (3)");
  });

  it("offers the build logs, a redeploy and a roll back in each row's menu", async () => {
    const user = userEvent.setup();
    render(<DataTableRecipeDeployments />, { wrapper: UiKitTestProviders });

    await user.click(screen.getByRole("button", { name: "Actions for Bump Prisma" }));
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["View build logs", "Redeploy", "Roll back to this"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Redeploy" }));
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("reads durations as minutes and seconds, a dash while running, and names a deployment by its commit", () => {
    expect(formatDuration(94)).toBe("1m 34s");
    expect(formatDuration(41)).toBe("41s");
    expect(formatDuration(undefined)).toBe("–");
    expect(deploymentName("d-1")).toBe("Fix checkout total rounding");
    expect(deploymentName("nope")).toBe("nope");
  });
});

describe("DataTableRecipeLogs", () => {
  it("draws ten compact lines a page, the newest first", () => {
    render(<DataTableRecipeLogs />, { wrapper: UiKitTestProviders });

    expect(rowIds()).toHaveLength(10);
    expect(rowIds().at(0)).toBe(`log-${String(LOGS.length)}`);
    expect(screen.getByRole("columnheader", { name: /Time/u }).getAttribute("aria-sort")).toBe("descending");
  });

  it("opens a line in a side sheet with its time, message, request and duration", async () => {
    const user = userEvent.setup();
    render(<DataTableRecipeLogs />, { wrapper: UiKitTestProviders });
    const newest = LOGS.at(-1);
    if (newest === undefined) throw new Error("the sample has lines");

    await user.click(screen.getByRole("button", { name: `Open ${logPanelTitle(newest)}` }));

    const sheet = within(await screen.findByRole("dialog", { name: logPanelTitle(newest) }));
    expect(sheet.getByText("Request")).toBeTruthy();
    expect(sheet.getByText(newest.requestId)).toBeTruthy();
    expect(sheet.getByText(`${String(newest.durationMs)} ms`)).toBeTruthy();
  });

  it("narrows by a level picked in its filter, and searches the message", async () => {
    const user = userEvent.setup();
    render(<DataTableRecipeLogs />, { wrapper: UiKitTestProviders });

    await user.click(screen.getByRole("button", { name: "Level" }));
    await user.click(screen.getByRole("button", { name: /^Error/u }));
    expect(rowIds()).toHaveLength(LOGS.filter((entry) => entry.level === "error").length);
    await user.type(screen.getByRole("searchbox"), "checkout");
    await waitFor(() => expect(rowIds()).toEqual([]));
  });

  it("counts each level and service among every line, the other filter narrowing them", async () => {
    const user = userEvent.setup();
    render(<DataTableRecipeLogs />, { wrapper: UiKitTestProviders });
    const errors = LOGS.filter((entry) => entry.level === "error");

    expect(await filterOptions(user, "Level")).toContain(`Error (${String(errors.length)})`);
    const service = errors.at(0)?.service ?? "";
    await user.click(screen.getByRole("button", { name: "Service" }));
    await user.click(screen.getByRole("button", { name: new RegExp(`^${service}`, "u") }));
    await user.keyboard("{Escape}");
    const inService = errors.filter((entry) => entry.service === service);
    expect(await filterOptions(user, "Level")).toContain(`Error (${String(inService.length)})`);
  });

  it("wraps round its sample lists, and names a line by its service and level", () => {
    expect(cycle(["a", "b"], 3, "z")).toBe("b");
    expect(cycle([], 3, "z")).toBe("z");
    const [first] = LOGS;
    if (first === undefined) throw new Error("the sample has lines");
    expect(logPanelTitle(first)).toBe(`${first.service} · ${first.level}`);
    expect(logSheetTitle(first.id)).toBe(logPanelTitle(first));
    expect(logSheetTitle("nope")).toBe("nope");
    expect(logSheetContent("nope")).toBeNull();
  });
});
