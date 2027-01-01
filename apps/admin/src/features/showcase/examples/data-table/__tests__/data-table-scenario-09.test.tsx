// @vitest-environment jsdom
// Scenario 9, Service Visit Planner, used: the sites open riskiest first with the band of key figures, Coverage flips
// the order, "Book all" books a ticked site's visits (with Undo), the side sheet opens its plan and history, and axe
// finds nothing serious.
import { SERVICE_VISIT_DAYS, SERVICE_VISIT_TODAY, type ServiceVisitRow, ServiceVisitRowSchema } from "@repo/contracts/showcase";
import type { GridAllMatchingTarget, GridBulkActionCommand } from "@repo/ui/components/data-table";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  SERVICE_VISIT_DATASET,
  bookedNotice,
  bookingTarget,
  DataTableScenario09Example,
  riskSorting,
  SiteSheet,
  visitOf,
  visitOn,
  visitWrites,
} from "@/features/showcase/examples/data-table/data-table-scenario-09";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";
import { csvLines, exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

const SITES = storedRows(SERVICE_VISIT_DATASET, ServiceVisitRowSchema);

/** The risk order: the lowest coverage first, then the most visits still to book, then the most missed. */
function riskOrder(left: ServiceVisitRow, right: ServiceVisitRow): number {
  return left.coverage - right.coverage || right.unbooked - left.unbooked || right.missed - left.missed;
}

const BY_RISK: readonly ServiceVisitRow[] = SITES.toSorted(riskOrder);

/** The riskiest site that still has a visit to book. */
function siteToBook(): ServiceVisitRow {
  const site = BY_RISK.find((candidate) => candidate.unbooked > 0);
  if (site === undefined) throw new Error("no site to book");
  return site;
}

/** The figure a KPI card of the band shows. */
function figure(id: string): string {
  const card = document.querySelector(`[data-kpi-id="${id}"]`);
  if (card === null) throw new Error(`no KPI ${id}`);
  return card.textContent;
}

/** How many visits are still to book across the sites. */
function toBook(sites: readonly ServiceVisitRow[]): number {
  return sites.reduce((sum, site) => sum + site.unbooked, 0);
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error");
  // jsdom lays nothing out: give the matrix's viewport a size, so its row and column windows mount every site.
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(1200);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1600);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(41);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe("DataTableScenario09Example", () => {
  installJsdomUiShims();

  it("draws the sites riskiest first, with the key figures and no serious accessibility issue", async () => {
    await renderOver(storedApi(SERVICE_VISIT_DATASET), <DataTableScenario09Example />);
    expect(screen.getByRole("grid", { name: "Service visit plan" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Key figures of the visit plan" })).toBeTruthy();
    expect(figure("unbooked")).toContain(String(toBook(SITES)));
    const coverage = screen.getByRole("columnheader", { name: /Coverage/u });
    expect(coverage.getAttribute("aria-sort")).toBe("ascending");
    const [, firstBodyRow] = screen.getAllByRole("row");
    expect(firstBodyRow?.textContent).toContain(BY_RISK.at(0)?.site ?? "");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("flips Coverage to the safest sites first, the API breaking ties by the visits to book and missed", async () => {
    const user = userEvent.setup();
    const api = storedApi(SERVICE_VISIT_DATASET);
    await renderOver(api, <DataTableScenario09Example />);
    const header = screen.getByRole("columnheader", { name: /Coverage/u });
    await user.click(within(header).getByRole("button", { name: /^Coverage/u }));
    await waitFor((): void => {
      expect(header.getAttribute("aria-sort")).toBe("descending");
      expect(api.asked.at(-1)?.query.sorting).toEqual([
        { field: "coverage", direction: "desc", nulls: "last" },
        { field: "unbooked", direction: "asc", nulls: "last" },
        { field: "missed", direction: "asc", nulls: "last" },
      ]);
    });
    const safest = SITES.toSorted((left, right) => riskOrder(right, left)).at(0);
    await waitFor((): void => {
      const [, firstBodyRow] = screen.getAllByRole("row");
      expect(firstBodyRow?.textContent).toContain(safest?.site ?? "");
    });
  });

  it("books every visit a ticked site still needs, then puts them back with Undo", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SERVICE_VISIT_DATASET), <DataTableScenario09Example />);
    const site = siteToBook();
    const count = site.unbooked;
    await user.click(screen.getByRole("checkbox", { name: `Select row ${site.site}` }));
    const bar = await screen.findByRole("group", { name: "Bulk actions" });
    await user.click(within(bar).getByRole("button", { name: "Book all" }));
    const notice = await screen.findByText(bookedNotice(count));
    expect(notice).toBeTruthy();
    await waitFor((): void => {
      expect(figure("unbooked")).toContain(String(toBook(SITES) - count));
    });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor((): void => {
      expect(figure("unbooked")).toContain(String(toBook(SITES)));
    });
  });

  it("books nothing and shows no notice for a site with no visit to book", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SERVICE_VISIT_DATASET), <DataTableScenario09Example />);
    const booked = SITES.find((candidate) => candidate.unbooked === 0);
    await user.click(screen.getByRole("checkbox", { name: `Select row ${booked?.site ?? ""}` }));
    const bar = await screen.findByRole("group", { name: "Bulk actions" });
    await user.click(within(bar).getByRole("button", { name: "Book all" }));
    await waitFor((): void => {
      expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();
    });
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("exports the plan as CSV from the API, one line per site with a column per day", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderOver(storedApi(SERVICE_VISIT_DATASET), <DataTableScenario09Example exportSink={sink} />);
    const { file } = await exportFile(user, sink, "CSV", /^Every matching row/u);
    expect(file?.name).toBe("Service visit plan.csv");
    const [header, ...lines] = csvLines(file);
    expect(header?.split(",").length).toBeGreaterThan(SERVICE_VISIT_DAYS.length);
    expect(lines).toHaveLength(SITES.length);
  });

  it("opens a site's plan and history in the side sheet", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SERVICE_VISIT_DATASET), <DataTableScenario09Example />);
    const site = siteToBook();
    await user.click(screen.getByRole("button", { name: `Open ${site.site}` }));
    const dialog = await screen.findByRole("dialog", { name: site.site });
    expect(within(dialog).getAllByText("To book").length).toBeGreaterThan(0);
    await user.click(within(dialog).getByRole("tab", { name: "History" }));
    const past = within(dialog).getByRole("list", { name: "Visits so far" });
    expect(within(past).getAllByRole("listitem").length).toBeGreaterThanOrEqual(site.history.length);
    expect(await accessibilityViolations(dialog)).toEqual([]);
  });

  it("says when a site has no visits from today", () => {
    const site = siteToBook();
    const quiet: ServiceVisitRow = {
      ...site,
      visits: Object.fromEntries(SERVICE_VISIT_DAYS.map((day) => [day, day < SERVICE_VISIT_TODAY ? "completed" : "none"])),
    };
    render(<SiteSheet site={quiet} />, { wrapper: UiKitTestProviders });
    expect(screen.getByText("No visits from today.")).toBeTruthy();
  });
});

describe("the visit plan", () => {
  it("reads a day's state, with a day without a visit as empty", () => {
    const site = siteToBook();
    const day = SERVICE_VISIT_DAYS.find((candidate) => site.visits[candidate] === "unbooked") ?? "";
    expect(visitOn(site, day)).toBe("unbooked");
    expect(visitOn(site, "2026-01-01")).toBeNull();
    const none = SERVICE_VISIT_DAYS.find((candidate) => site.visits[candidate] === "none") ?? "";
    expect(visitOn(site, none)).toBeNull();
  });

  it("reads a day's column value as the day's visit", () => {
    const site = siteToBook();
    const day = SERVICE_VISIT_DAYS.find((candidate) => site.visits[candidate] === "unbooked") ?? "";
    expect(visitOf(day)(site)).toBe("unbooked");
  });

  it("breaks a coverage sort's ties by the visits to book and missed, the other way round, and leaves other sorts", () => {
    expect(riskSorting([{ field: "coverage", direction: "asc", nulls: "last" }])).toEqual([
      { field: "coverage", direction: "asc", nulls: "last" },
      { field: "unbooked", direction: "desc", nulls: "last" },
      { field: "missed", direction: "desc", nulls: "last" },
    ]);
    expect(riskSorting([{ field: "site", direction: "asc", nulls: "last" }])).toEqual([
      { field: "site", direction: "asc", nulls: "last" },
    ]);
  });

  it("books picked sites or every matching one at its count, refuses one without a count, and releases on Undo", () => {
    const onBooked = vi.fn();
    const matching: Omit<GridAllMatchingTarget, "count"> = {
      kind: "all-matching",
      queryKey: "q",
      filter: null,
      search: "Kuantan",
      excludedRowIds: ["S2"],
    };
    expect(bookingTarget({ kind: "rows", rowIds: ["S1"] })).toEqual({ kind: "rows", rowIds: ["S1"] });
    expect(bookingTarget({ ...matching, count: 3 })).toEqual({
      kind: "all-matching",
      match: { filter: null, search: "Kuantan" },
      excludedRowIds: ["S2"],
      count: 3,
    });
    expect(bookingTarget({ ...matching, count: null })).toBeNull();
    const bulk: Omit<GridBulkActionCommand, "target"> = { type: "row.bulk-action", commandId: "c-1", actionId: "book-all" };
    expect(visitWrites({ ...bulk, target: { ...matching, count: null } }, onBooked)).toBeNull();
    expect(visitWrites({ ...bulk, target: { kind: "rows", rowIds: ["S1"] } }, onBooked)).toEqual([
      { kind: "bookVisits", datasetId: SERVICE_VISIT_DATASET, target: { kind: "rows", rowIds: ["S1"] }, onBooked },
    ]);
    const visits = [{ rowId: "S1", day: "2026-12-29" }];
    expect(visitWrites({ type: "release-visits", commandId: "c-2", visits }, onBooked)).toEqual([
      { kind: "releaseVisits", datasetId: SERVICE_VISIT_DATASET, visits },
    ]);
  });

  it("counts the booked visits in the Undo notice", () => {
    expect(bookedNotice(1)).toBe("1 visit booked.");
    expect(bookedNotice(3)).toBe("3 visits booked.");
  });
});
