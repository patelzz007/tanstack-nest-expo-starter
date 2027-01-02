// @vitest-environment jsdom
// The analytics recipes on the new DataTable, part two: anomaly investigation, the plan comparison, live status,
// deployments and logs. Each draws its sample, does what its features turn on, passes an axe scan and logs nothing.
// Each reads its rows from the API's dataset (#51), so the tests answer from the rows the API stores, and a sort, a
// filter, a search and a count are the API's.
import {
  DeploymentRowSchema,
  LogEntryRowSchema,
  ObservationRowSchema,
  PlanFeatureRowSchema,
  ServiceProbeRowSchema,
} from "@repo/contracts/showcase";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  anomalyOf,
  DataTableRecipeAnomalyInvestigation,
  deviationOf,
  rangeBarName,
} from "@/features/showcase/examples/data-table/data-table-recipe-anomaly-investigation";
import {
  comparisonColumns,
  DataTableRecipeComparison,
  HIGHLIGHT_CLASS,
  RECOMMENDED_PLAN,
} from "@/features/showcase/examples/data-table/data-table-recipe-comparison";
import {
  DataTableRecipeDeployments,
  formatDuration,
} from "@/features/showcase/examples/data-table/data-table-recipe-deployments";
import {
  DataTableRecipeLiveStatus,
  PROBE_INTERVAL_MS,
} from "@/features/showcase/examples/data-table/data-table-recipe-live-status";
import { DataTableRecipeLogs, logPanelTitle } from "@/features/showcase/examples/data-table/data-table-recipe-logs";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { lastQuery, storedRows } from "../../../../../../test/showcase/stored-showcase-data";
import { examplesApi, renderWithRows } from "./data-table-examples-api";

installJsdomUiShims();

/** The rows the API stores for the recipes. */
const OPERATIONS = storedRows("observations-operations", ObservationRowSchema);
const FINANCE = storedRows("observations-finance", ObservationRowSchema);
const FEATURE_ROWS = storedRows("plan-features", PlanFeatureRowSchema);
const PROBES = storedRows("service-probes", ServiceProbeRowSchema);
const DEPLOYMENTS = storedRows("deployments", DeploymentRowSchema);
const LOGS = storedRows("service-logs", LogEntryRowSchema);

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
    const { container } = await renderWithRows(<Recipe />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTableRecipeAnomalyInvestigation", () => {
  it("names each band and dot in words, and pills the level", async (): Promise<void> => {
    await renderWithRows(<DataTableRecipeAnomalyInvestigation />);

    expect(screen.getByRole("img", { name: "Expected 180 to 260, observed 410" })).toBeTruthy();
    expect(cellOf("op-1", "deviation").textContent).toBe("Above range");
    expect(cellOf("op-3", "deviation").textContent).toBe("Below range");
    expect(cellOf("op-2", "observed").textContent).toBe("7");
  });

  it("sorts the furthest outliers first from the status header, on the API", async (): Promise<void> => {
    const api = examplesApi();
    await renderWithRows(<DataTableRecipeAnomalyInvestigation />, api.Providers);

    fireEvent.click(screen.getByRole("button", { name: /Status/u }));

    await waitFor((): void => {
      expect(rowIds()).toEqual(["op-1", "op-3", "op-2", "op-4"]);
    });
    expect(lastQuery(api.asked)?.sorting).toEqual([{ field: "deviation", direction: "desc", nulls: "last" }]);
  });

  it("switches to the finance data set from the heading, and ignores an empty pick", async (): Promise<void> => {
    await renderWithRows(<DataTableRecipeAnomalyInvestigation />);

    fireEvent.click(screen.getByRole("button", { name: "Finance" }));
    await waitFor((): void => {
      expect(rowIds()).toEqual(FINANCE.map((row) => row.id));
    });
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
    // The API sorts by the deviation it stores with each series: the same figure.
    for (const observation of [...OPERATIONS, ...FINANCE]) {
      expect(observation.deviation).toBeCloseTo(deviationOf(observation));
    }
    expect(rangeBarName(queue)).toBe("Expected 40 to 120, observed 18");
  });
});

describe("DataTableRecipeComparison", () => {
  it("ticks and crosses each plan's features in words, and names the recommended plan", async (): Promise<void> => {
    const { container } = await renderWithRows(<DataTableRecipeComparison />);

    expect(within(cellOf("sso", "business")).getByText("Included")).toBeTruthy();
    expect(within(cellOf("sso", "starter")).getByText("Not included")).toBeTruthy();
    expect(cellOf("support", "enterprise").textContent).toBe("Dedicated manager");
    expect(screen.getByRole("columnheader", { name: /Business\s*Recommended/u })).toBeTruthy();
    expect(
      container.querySelector('[data-slot="data-table"]')?.closest(".\\[\\&_\\[data-column-id\\=business\\]\\]\\:bg-primary\\/8"),
    ).toBeTruthy();
  });

  it("drops and brings back a plan's column, and keeps at least one", async (): Promise<void> => {
    await renderWithRows(<DataTableRecipeComparison />);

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
  it("reads the probes again every interval while live, and stops when paused", async (): Promise<void> => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = examplesApi();
    await renderWithRows(<DataTableRecipeLiveStatus />, api.Providers);
    expect(cellOf("api", "health").textContent).toBe("Operational");
    expect(cellOf("payments", "health").textContent).toBe("Degraded");
    const before = api.asked.length;

    await act(async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(PROBE_INTERVAL_MS);
    });
    await waitFor((): void => {
      expect(api.asked.length).toBeGreaterThan(before);
    });

    fireEvent.click(screen.getByRole("switch", { name: "Live" }));
    const paused = api.asked.length;
    await act(async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(PROBE_INTERVAL_MS * 3);
    });
    expect(api.asked.length).toBe(paused);
    expect(rowIds()).toEqual(PROBES.map((probe) => probe.id));
  });

  it("sorts by a header on the API", async (): Promise<void> => {
    const api = examplesApi();
    await renderWithRows(<DataTableRecipeLiveStatus />, api.Providers);

    fireEvent.click(screen.getByRole("button", { name: /Latency/u }));

    await waitFor((): void => {
      expect(rowIds().at(0)).toBe("payments");
    });
    expect(lastQuery(api.asked)?.sorting).toEqual([{ field: "latencyMs", direction: "desc", nulls: "last" }]);
  });
});

describe("DataTableRecipeDeployments", () => {
  it("names its table's section apart from the showcase section it sits in, so the landmarks stay unique", async (): Promise<void> => {
    await renderWithRows(
      <section aria-labelledby="deployments-title">
        <h2 id="deployments-title">Deployments</h2>
        <DataTableRecipeDeployments />
      </section>,
    );

    expect(screen.getAllByRole("region", { name: "Deployments" })).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Recent deployments" })).toBeTruthy();
  });

  it("draws the newest deployment first, with its status, environment and duration", async (): Promise<void> => {
    await renderWithRows(<DataTableRecipeDeployments />);

    expect(screen.getByRole("columnheader", { name: /Started/u }).getAttribute("aria-sort")).toBe("descending");
    const newestFirst = DEPLOYMENTS.toSorted((left, right) => right.startedAtEpochMs - left.startedAtEpochMs);
    await waitFor((): void => {
      expect(rowIds()).toEqual(newestFirst.map((deployment) => deployment.id));
    });
    expect(cellOf("d-3", "state").textContent).toBe("Failed");
    expect(cellOf("d-1", "environment").textContent).toBe("Production");
  });

  it("searches the commit and the branch on the API, but not the other columns", async (): Promise<void> => {
    const user = userEvent.setup();
    const api = examplesApi();
    await renderWithRows(<DataTableRecipeDeployments />, api.Providers);

    await user.type(screen.getByRole("searchbox"), "feat/");
    await waitFor(() => expect(rowIds().toSorted()).toEqual(["d-2", "d-5"]));
    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "production");
    await waitFor(() => expect(lastQuery(api.asked)?.search).toBe("production"));
    await waitFor(() => expect(rowIds()).toEqual([]));
  });

  it("narrows by a status picked in its filter", async (): Promise<void> => {
    const user = userEvent.setup();
    await renderWithRows(<DataTableRecipeDeployments />);

    await user.click(screen.getByRole("button", { name: "Status" }));
    await user.click(screen.getByRole("button", { name: /^Ready/u }));

    await waitFor((): void => {
      expect(rowIds().toSorted()).toEqual(["d-1", "d-4", "d-6"]);
    });
  });

  it("counts each status among the deployments the search leaves", async (): Promise<void> => {
    const user = userEvent.setup();
    await renderWithRows(<DataTableRecipeDeployments />);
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

  it("offers the build logs, a redeploy and a roll back in each row's menu", async (): Promise<void> => {
    const user = userEvent.setup();
    await renderWithRows(<DataTableRecipeDeployments />);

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

  it("reads durations as minutes and seconds, and a dash while running", () => {
    expect(formatDuration(94)).toBe("1m 34s");
    expect(formatDuration(41)).toBe("41s");
    expect(formatDuration(undefined)).toBe("–");
  });
});

describe("DataTableRecipeLogs", () => {
  it("draws ten compact lines a page, the newest first", async (): Promise<void> => {
    const api = examplesApi();
    await renderWithRows(<DataTableRecipeLogs />, api.Providers);

    expect(rowIds()).toHaveLength(10);
    expect(rowIds().at(0)).toBe(`log-${String(LOGS.length)}`);
    expect(api.asked.at(0)?.query.sorting).toEqual([{ field: "atEpochMs", direction: "desc", nulls: "last" }]);
    expect(screen.getByRole("columnheader", { name: /Time/u }).getAttribute("aria-sort")).toBe("descending");
  });

  it("opens a line in a side sheet with its time, message, request and duration", async (): Promise<void> => {
    const user = userEvent.setup();
    await renderWithRows(<DataTableRecipeLogs />);
    const newest = LOGS.at(-1);
    if (newest === undefined) throw new Error("the sample has lines");

    await user.click(screen.getByRole("button", { name: `Open ${logPanelTitle(newest)}` }));

    const sheet = within(await screen.findByRole("dialog", { name: logPanelTitle(newest) }));
    expect(sheet.getByText("Request")).toBeTruthy();
    expect(sheet.getByText(newest.requestId)).toBeTruthy();
    expect(sheet.getByText(`${String(newest.durationMs)} ms`)).toBeTruthy();
  });

  it("narrows by a level picked in its filter, and searches the message", async (): Promise<void> => {
    const user = userEvent.setup();
    await renderWithRows(<DataTableRecipeLogs />);

    await user.click(screen.getByRole("button", { name: "Level" }));
    await user.click(screen.getByRole("button", { name: /^Error/u }));
    await waitFor((): void => {
      expect(rowIds()).toHaveLength(LOGS.filter((entry) => entry.level === "error").length);
    });
    await user.type(screen.getByRole("searchbox"), "checkout");
    await waitFor(() => expect(rowIds()).toEqual([]));
  });

  it("counts each level and service among every line, the other filter narrowing them", async (): Promise<void> => {
    const user = userEvent.setup();
    await renderWithRows(<DataTableRecipeLogs />);
    const errors = LOGS.filter((entry) => entry.level === "error");

    expect(await filterOptions(user, "Level")).toContain(`Error (${String(errors.length)})`);
    const service = errors.at(0)?.service ?? "";
    await user.click(screen.getByRole("button", { name: "Service" }));
    await user.click(screen.getByRole("button", { name: new RegExp(`^${service}`, "u") }));
    await user.keyboard("{Escape}");
    const inService = errors.filter((entry) => entry.service === service);
    expect(await filterOptions(user, "Level")).toContain(`Error (${String(inService.length)})`);
  });

  it("names a line by its service and level", () => {
    const [first] = LOGS;
    if (first === undefined) throw new Error("the sample has lines");
    expect(logPanelTitle(first)).toBe(`${first.service} · ${first.level}`);
  });
});
