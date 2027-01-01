// @vitest-environment jsdom
import {
  PROSPECT_LISTS,
  PROSPECT_REP_NAMES,
  type ProspectIndustry,
  type ProspectRow,
  ProspectRowSchema,
} from "@repo/contracts/showcase";
import type { GridRecordTarget } from "@repo/ui/components/data-table";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  DataTableScenario23Example,
  HAND_OVER,
  handOverAnswer,
  handOverChanges,
  NO_REP_PICKED,
  PROSPECT_FULL_SIZE,
  PROSPECT_OPENING_SIZE,
  industryTone,
  intentTone,
  pickedProspects,
  ProspectSheet,
  prospectDatasetOf,
  prospectSheetOf,
} from "@/features/showcase/examples/data-table/data-table-scenario-23";

import { choose } from "../../../../../../../../packages/ui/test/choose";
import type { ShowcaseApiFake } from "../../../../../../test/showcase/fake-showcase-api";
import {
  bodyCell,
  kpiLabels,
  kpiTile,
  pageViolations,
  rowIds,
  tableNamed,
  useScenarioHarness,
} from "./data-table-scenario-16-30-harness";
import { fixtureDataset, fixturesApi, renderOver } from "./data-table-scenario-api";
import { addBuilderCondition, chooseView, saveViewAs } from "./data-table-wiring-test-kit";

useScenarioHarness();

const INDUSTRIES: readonly ProspectIndustry[] = ["Retail", "Manufacturing", "Logistics", "Hospitality", "Healthcare"];

/** The first activity instant a prospect may have: 2026-01-01 in Kuala Lumpur. */
const ACTIVITY_FROM_MS = Date.UTC(2025, 11, 31, 16);

/** Prospect `index` of the test's lists: every figure spread by the index, every fifth on one saved list. */
function prospect(index: number): ProspectRow {
  const number = String(index + 1).padStart(5, "0");
  return ProspectRowSchema.parse({
    id: `PR-${number}`,
    company: `Company ${number}`,
    contact: `Contact ${number}`,
    contactInitials: "CO",
    email: `prospect${number}@example.com`,
    title: "Founder",
    industry: INDUSTRIES.at(index % INDUSTRIES.length),
    state: index % 2 === 0 ? "Selangor" : "Johor",
    employees: 5 + ((index * 37) % 995),
    intentScore: (index * 53) % 101,
    intentTopic: "Payroll",
    stage: "new",
    owner: PROSPECT_REP_NAMES.at(index % PROSPECT_REP_NAMES.length),
    lists: index % 5 === 0 ? [PROSPECT_LISTS.at(index % PROSPECT_LISTS.length)] : [],
    lastActivityAt: ACTIVITY_FROM_MS + index * 60_000,
    estimatedValue: index * 1000,
  });
}

/** `size` prospects. */
function prospects(size: number): readonly ProspectRow[] {
  return Array.from({ length: size }, (_, index) => prospect(index));
}

// A few hundred prospects prove the window, the sizes, search and sorting; the page's 10,000 and 50,000 are for the
// browser.
const OPENING = 300;
const FULL = 600;

// jsdom lays nothing out: a 480 by 1280 viewport, so the row window has rows to mount.
let viewport: readonly { mockRestore: () => void }[] = [];
beforeEach((): void => {
  viewport = [
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480),
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1280),
    // Every measured row is 40 tall, so the window settles instead of growing on rows of no height.
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40),
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 150, 40)),
  ];
});
afterEach((): void => {
  for (const spy of viewport) spy.mockRestore();
  localStorage.clear();
});

const OPENING_ROWS = prospects(OPENING);
const FULL_ROWS = prospects(FULL);

/** The API, with a list of each size: their rows, under the stored description of the prospect database. */
function prospectApi(): ShowcaseApiFake {
  return fixturesApi(
    new Map([
      [prospectDatasetOf(OPENING), fixtureDataset("prospect-database", OPENING_ROWS, prospectDatasetOf(OPENING))],
      [prospectDatasetOf(FULL), fixtureDataset("prospect-database", FULL_ROWS, prospectDatasetOf(FULL))],
    ]),
  );
}

/** The prospects of the opening list by id. */
function prospectsById(): ReadonlyMap<string, ProspectRow> {
  return new Map(OPENING_ROWS.map((row): [string, ProspectRow] => [row.id, row]));
}

/** The test's prospects, warmest first, as the list opens. */
function warmestFirst(): readonly ProspectRow[] {
  return OPENING_ROWS.toSorted((left, right) => right.intentScore - left.intentScore);
}

/** The prospect at `index` of the list as it opens. */
function openingRow(index: number): ProspectRow {
  const row = warmestFirst().at(index);
  if (row === undefined) throw new Error(`No prospect ${String(index)}`);
  return row;
}

describe("scenario 23, Prospect Database", () => {
  it("asks the API for a cursor page of the warmest prospects, mounts only a window of them, warmest first, under the intent cards", async () => {
    expect([PROSPECT_OPENING_SIZE, PROSPECT_FULL_SIZE]).toEqual([10_000, 50_000]);
    expect([prospectDatasetOf(PROSPECT_OPENING_SIZE), prospectDatasetOf(PROSPECT_FULL_SIZE)]).toEqual([
      "prospect-database-10000",
      "prospect-database",
    ]);
    const api = prospectApi();
    await renderOver(api, <DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    expect(api.asked.at(0)).toEqual({
      datasetId: "prospect-database-300",
      query: {
        sorting: [{ field: "intentScore", direction: "desc", nulls: "last" }],
        filter: null,
        search: "",
        pagination: { kind: "cursor", cursor: null, pageSize: 100 },
        grouping: [],
      },
    });
    const table = tableNamed("Prospects");
    const mounted = rowIds(table);
    expect(mounted.length).toBeGreaterThan(0);
    expect(mounted.length).toBeLessThan(60);
    expect(mounted.at(0)).toBe(openingRow(0).id);
    expect(bodyCell(table, openingRow(0).id, "company").getAttribute("data-pinned")).toBe("start");
    expect(kpiLabels("Intent")).toEqual(["prospects", "high", "warm", "cold", "pipeline"]);
    expect(kpiTile("prospects").textContent).toContain("50,000");
    expect(kpiTile("pipeline").textContent).toMatch(/RM/u);
    expect(await pageViolations()).toEqual([]);
  });

  it("switches to the full list, still a window of it", async () => {
    const user = userEvent.setup();
    const api = prospectApi();
    await renderOver(api, <DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    await choose(user, screen.getByLabelText("Prospects in the list"), FULL.toLocaleString("en-MY"));
    await waitFor((): void => {
      expect(api.asked.map(({ datasetId }) => datasetId)).toContain("prospect-database-600");
    });
    expect(rowIds(tableNamed("Prospects")).length).toBeLessThan(60);
  });

  it("finds one prospect by e-mail across every row", async () => {
    await renderOver(prospectApi(), <DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const wanted = openingRow(250);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search rows" }), { target: { value: wanted.email } });
    const table = tableNamed("Prospects");
    await waitFor((): void => expect(rowIds(table)).toEqual([wanted.id]));
    expect(
      within(bodyCell(table, wanted.id, "email"))
        .getByRole("link")
        .getAttribute("href"),
    ).toBe(`mailto:${wanted.email}`);
  });

  it("keeps the cold prospects from the filter builder, with a chip that takes the rule off", async () => {
    const user = userEvent.setup();
    await renderOver(prospectApi(), <DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const table = tableNamed("Prospects");
    await addBuilderCondition(user, { column: "Intent", operator: "is at most", value: "30" });
    const byId = prospectsById();
    await waitFor((): void => {
      expect(rowIds(table).every((id) => (byId.get(id)?.intentScore ?? 100) <= 30)).toBe(true);
    });
    const cold = OPENING_ROWS.filter((row) => row.intentScore <= 30);
    expect(kpiTile("prospects").textContent).toContain("50,000");
    expect(rowIds(table).length).toBeLessThanOrEqual(cold.length);
    await user.click(screen.getByRole("button", { name: "Remove filter: Intent is at most 30" }));
    await waitFor((): void => expect(rowIds(table).at(0)).toBe(openingRow(0).id));
  });

  it("shows one saved list from its preset, and keeps that arrangement as a view to come back to", async () => {
    const user = userEvent.setup();
    await renderOver(prospectApi(), <DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const table = tableNamed("Prospects");
    const lists = screen.getByRole("group", { name: "Saved lists" });
    const byId = prospectsById();
    const onDormant = (): boolean => rowIds(table).every((id) => byId.get(id)?.lists.includes("Dormant") === true);
    await user.click(within(lists).getByRole("button", { name: "Dormant" }));
    await waitFor((): void => expect(onDormant()).toBe(true));
    await saveViewAs(user, "Dormant, warmest first");
    await user.click(within(lists).getByRole("button", { name: "Dormant" }));
    await waitFor((): void => expect(rowIds(table).at(0)).toBe(openingRow(0).id));
    await chooseView(user, "Dormant, warmest first");
    await waitFor((): void => expect(onDormant()).toBe(true));
  });

  it("sorts by the number of employees, largest first, when its header is pressed", async () => {
    await renderOver(prospectApi(), <DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const table = tableNamed("Prospects");
    fireEvent.click(within(table).getByRole("button", { name: /^Employees/u }));
    const largest = Math.max(...OPENING_ROWS.map((row) => row.employees));
    await waitFor((): void => {
      const first = OPENING_ROWS.find((row) => row.id === rowIds(table).at(0));
      expect(first?.employees).toBe(largest);
    });
  });

  it("hands the ticked prospects over to the rep picked, and says to pick one first", async () => {
    const user = userEvent.setup();
    await renderOver(prospectApi(), <DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const table = tableNamed("Prospects");
    const [first, second] = [openingRow(0), openingRow(1)];
    fireEvent.click(within(table).getByRole("checkbox", { name: `Select row ${first.company}` }));
    fireEvent.click(within(table).getByRole("checkbox", { name: `Select row ${second.company}` }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    fireEvent.click(within(bar).getByRole("button", { name: "Hand over" }));
    expect((await within(bar).findByRole("alert")).textContent).toContain(NO_REP_PICKED);
    const rep = PROSPECT_REP_NAMES.find((each) => each !== first.owner && each !== second.owner) ?? "";
    const handOver = screen.getByLabelText("Hand ticked prospects over to");
    expect(handOver.textContent).toContain("Pick a rep");
    await choose(user, handOver, rep);
    fireEvent.click(within(bar).getByRole("button", { name: "Try again" }));
    await waitFor((): void => expect(bodyCell(table, first.id, "owner").textContent).toContain(rep));
    expect(bodyCell(table, second.id, "owner").textContent).toContain(rep);
    expect(bodyCell(table, second.id, "stage").textContent).toContain("Handed over");
    expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();
    fireEvent.click(within(table).getByRole("button", { name: `Open ${first.company}` }));
    expect((await screen.findByRole("dialog", { name: first.company })).textContent).toContain(rep);
  });

  it("opens a prospect in the side sheet", async () => {
    await renderOver(prospectApi(), <DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const first = openingRow(0);
    fireEvent.click(within(tableNamed("Prospects")).getByRole("button", { name: `Open ${first.company}` }));
    const sheet = await screen.findByRole("dialog", { name: first.company });
    expect(within(sheet).getByText(first.email)).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("tones and moves prospects as the list says", () => {
    const [row] = OPENING_ROWS;
    if (row === undefined) throw new Error("No prospects");
    expect(industryTone("Retail")).toBe("blue");
    expect(industryTone("Mining")).toBe("secondary");
    expect(intentTone({ ...row, intentScore: 90 })).toBe("success");
    expect(intentTone({ ...row, intentScore: 50 })).toBe("warning");
    expect(intentTone({ ...row, intentScore: 10 })).toBe("muted");
    expect(pickedProspects({ kind: "rows", rowIds: ["a", "b"] })).toEqual(new Set(["a", "b"]));
    const everyMatch: GridRecordTarget = {
      kind: "all-matching",
      queryKey: "q",
      excludedRowIds: [],
      count: 3,
      filter: null,
      search: "",
    };
    expect(pickedProspects(everyMatch)).toEqual(new Set());
    expect(HAND_OVER.enabled?.(everyMatch)).toBe(false);
    expect(handOverAnswer("c1", "Aisyah")).toEqual({ kind: "applied", commandId: "c1" });
    expect(handOverChanges({ type: "hand-over", commandId: "c1", datasetId: "d", rowIds: [row.id], owner: "Aisyah" })).toEqual([
      { datasetId: "d", rowId: row.id, changes: { owner: "Aisyah", stage: "handed-over" }, version: null },
    ]);
    expect(prospectSheetOf({ id: "missing" })).toBeNull();
    render(<ProspectSheet prospect={{ ...row, lists: [] }} />);
    expect(screen.getByText("None")).toBeDefined();
    render(<ProspectSheet prospect={{ ...row, lists: ["Q1 outreach", "Dormant"] }} />);
    expect(screen.getByText("Q1 outreach, Dormant")).toBeDefined();
  });
});
