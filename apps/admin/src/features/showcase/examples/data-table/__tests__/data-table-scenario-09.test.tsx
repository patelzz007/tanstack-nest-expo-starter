// @vitest-environment jsdom
// Scenario 9, Service Visit Planner, used: the sites open riskiest first with the band of key figures, Coverage flips
// the order, "Book all" books a ticked site's visits (with Undo), the side sheet opens its plan and history, and axe
// finds nothing serious.
import { SERVICE_VISIT_DAYS, SERVICE_VISIT_TODAY, type ServiceVisitRow, ServiceVisitRowSchema } from "@repo/contracts/showcase";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  SERVICE_VISIT_DATASET,
  bookedNotice,
  bookedSite,
  DataTableScenario09Example,
  riskOrder,
  SiteSheet,
  visitBoardAfter,
  visitOn,
  visitsIn,
  type VisitBoard,
} from "@/features/showcase/examples/data-table/data-table-scenario-09";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";
import { csvLines, exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

const SITES = storedRows(SERVICE_VISIT_DATASET, ServiceVisitRowSchema);
const BY_RISK: readonly ServiceVisitRow[] = SITES.toSorted(riskOrder);

/** The riskiest site that still has a visit to book. */
function siteToBook(): ServiceVisitRow {
  const site = BY_RISK.find((candidate) => visitsIn(candidate, "unbooked") > 0);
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
  return sites.reduce((sum, site) => sum + visitsIn(site, "unbooked"), 0);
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

  it("flips Coverage to the safest sites first", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SERVICE_VISIT_DATASET), <DataTableScenario09Example />);
    const header = screen.getByRole("columnheader", { name: /Coverage/u });
    await user.click(within(header).getByRole("button", { name: /^Coverage/u }));
    await waitFor((): void => {
      expect(header.getAttribute("aria-sort")).toBe("descending");
    });
    const [, firstBodyRow] = screen.getAllByRole("row");
    const safest = SITES.toSorted((left, right) => riskOrder(right, left)).at(0);
    expect(firstBodyRow?.textContent).toContain(safest?.site ?? "");
  });

  it("books every visit a ticked site still needs, then puts them back with Undo", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SERVICE_VISIT_DATASET), <DataTableScenario09Example />);
    const site = siteToBook();
    const count = visitsIn(site, "unbooked");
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

  it("exports the plan shown as CSV, one line per site with a column per day", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderOver(storedApi(SERVICE_VISIT_DATASET), <DataTableScenario09Example exportSink={sink} />);
    const { file, message } = await exportFile(user, sink, "CSV");
    expect(file?.name).toBe("Service visit plan.csv");
    expect(message).toBe(`Saved Service visit plan.csv with ${String(SITES.length)} rows.`);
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

  it("orders by coverage, then visits to book, then visits missed", () => {
    const site = siteToBook();
    const low = { ...site, coverage: 10 };
    expect(riskOrder(low, { ...site, coverage: 90 })).toBeLessThan(0);
    const booked = bookedSite(site);
    expect(riskOrder({ ...site, coverage: 50 }, { ...booked, coverage: 50 })).toBeLessThan(0);
    const missed: ServiceVisitRow = { ...booked, visits: { ...booked.visits, [SERVICE_VISIT_DAYS.at(0) ?? ""]: "missed" } };
    expect(riskOrder({ ...missed, coverage: 50 }, { ...booked, coverage: 50 })).toBeLessThanOrEqual(0);
    expect(riskOrder(site, site)).toBe(0);
  });

  it("books every site a bulk target names, skips a target with nothing to book, and undoes the last booking", () => {
    const board: VisitBoard = { sites: SITES, lastBooking: null };
    const site = siteToBook();
    const everything = visitBoardAfter(board, {
      kind: "book",
      target: { kind: "all-matching", queryKey: "q", filter: null, search: "", excludedRowIds: [site.id], count: null },
    });
    expect(toBook(everything.sites)).toBe(visitsIn(site, "unbooked"));
    expect(everything.lastBooking?.visits).toBe(toBook(SITES) - visitsIn(site, "unbooked"));
    const booked = bookedSite(site);
    expect(visitsIn(booked, "unbooked")).toBe(0);
    expect(booked.coverage).toBe(
      Math.round(((visitsIn(booked, "completed") + visitsIn(booked, "booked")) / site.visitsDue) * 1000) / 10,
    );
    const again = visitBoardAfter(
      { sites: [booked], lastBooking: null },
      { kind: "book", target: { kind: "rows", rowIds: [site.id] } },
    );
    expect(again.lastBooking).toBeNull();
    expect(visitBoardAfter(everything, { kind: "undo" }).sites).toBe(SITES);
    expect(visitBoardAfter(board, { kind: "undo" })).toBe(board);
  });

  it("counts the booked visits in the Undo notice", () => {
    expect(bookedNotice(1)).toBe("1 visit booked.");
    expect(bookedNotice(3)).toBe("3 visits booked.");
  });
});
