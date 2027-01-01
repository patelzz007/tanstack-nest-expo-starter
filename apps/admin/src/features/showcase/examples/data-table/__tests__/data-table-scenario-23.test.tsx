// @vitest-environment jsdom
import type { GridRecordTarget } from "@repo/ui/components/data-table";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  DataTableScenario23Example,
  handedOver,
  HAND_OVER,
  handOverAnswer,
  NO_REP_PICKED,
  PROSPECT_FULL_SIZE,
  PROSPECT_OPENING_SIZE,
  industryTone,
  intentTone,
  pickedProspects,
  ProspectSheet,
  prospectRows,
  ProspectBook,
  prospectSheetFor,
} from "@/features/showcase/examples/data-table/data-table-scenario-23";
import { PROSPECT_REPS, type ProspectRow } from "@/features/showcase/sample-data/data-grid";

import { choose } from "../../../../../../../../packages/ui/test/choose";
import {
  bodyCell,
  kpiLabels,
  kpiTile,
  pageViolations,
  renderScenario,
  rowIds,
  tableNamed,
  useScenarioHarness,
} from "./data-table-scenario-16-30-harness";
import { addBuilderCondition, chooseView, saveViewAs } from "./data-table-wiring-test-kit";

useScenarioHarness();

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

/** The prospects of the opening list by id. */
function prospectsById(): ReadonlyMap<string, ProspectRow> {
  return new Map(prospectRows(OPENING).map((row): [string, ProspectRow] => [row.id, row]));
}

/** The seeded prospects, warmest first, as the list opens. */
function warmestFirst(): readonly ProspectRow[] {
  return prospectRows(OPENING).toSorted((left, right) => right.intentScore - left.intentScore);
}

/** The prospect at `index` of the list as it opens. */
function openingRow(index: number): ProspectRow {
  const row = warmestFirst().at(index);
  if (row === undefined) throw new Error(`No prospect ${String(index)}`);
  return row;
}

describe("scenario 23, Prospect Database", () => {
  it("makes the seeded prospects once, mounts only a window of them, warmest first, under the intent cards", async () => {
    expect([PROSPECT_OPENING_SIZE, PROSPECT_FULL_SIZE]).toEqual([10_000, 50_000]);
    expect(prospectRows(OPENING)).toHaveLength(OPENING);
    expect(prospectRows(OPENING)).toBe(prospectRows(OPENING));
    renderScenario(<DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const table = tableNamed("Prospects");
    const mounted = rowIds(table);
    expect(mounted.length).toBeGreaterThan(0);
    expect(mounted.length).toBeLessThan(60);
    expect(mounted.at(0)).toBe(openingRow(0).id);
    expect(bodyCell(table, openingRow(0).id, "company").getAttribute("data-pinned")).toBe("start");
    expect(kpiLabels("Intent")).toEqual(["prospects", "high", "warm", "cold", "pipeline"]);
    expect(kpiTile("prospects").textContent).toContain("300");
    expect(kpiTile("pipeline").textContent).toMatch(/RM/u);
    expect(await pageViolations()).toEqual([]);
  });

  it("switches to the full list, still a window of it", async () => {
    const user = userEvent.setup();
    renderScenario(<DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    await choose(user, screen.getByLabelText("Prospects in the list"), FULL.toLocaleString("en-MY"));
    expect(kpiTile("prospects").textContent).toContain("600");
    expect(prospectRows(FULL)).toHaveLength(FULL);
    expect(rowIds(tableNamed("Prospects")).length).toBeLessThan(60);
  });

  it("finds one prospect by e-mail across every row", async () => {
    renderScenario(<DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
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
    renderScenario(<DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const table = tableNamed("Prospects");
    await addBuilderCondition(user, { column: "Intent", operator: "is at most", value: "30" });
    const byId = prospectsById();
    await waitFor((): void => {
      expect(rowIds(table).every((id) => (byId.get(id)?.intentScore ?? 100) <= 30)).toBe(true);
    });
    const cold = prospectRows(OPENING).filter((row) => row.intentScore <= 30);
    expect(kpiTile("prospects").textContent).toContain(String(OPENING));
    expect(rowIds(table).length).toBeLessThanOrEqual(cold.length);
    await user.click(screen.getByRole("button", { name: "Remove filter: Intent is at most 30" }));
    await waitFor((): void => expect(rowIds(table).at(0)).toBe(openingRow(0).id));
  });

  it("shows one saved list from its preset, and keeps that arrangement as a view to come back to", async () => {
    const user = userEvent.setup();
    renderScenario(<DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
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

  it("sorts by the number of employees, largest first, when its header is pressed", () => {
    renderScenario(<DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const table = tableNamed("Prospects");
    fireEvent.click(within(table).getByRole("button", { name: /^Employees/u }));
    const largest = Math.max(...prospectRows(OPENING).map((row) => row.employees));
    const first = prospectRows(OPENING).find((row) => row.id === rowIds(table).at(0));
    expect(first?.employees).toBe(largest);
  });

  it("hands the ticked prospects over to the rep picked, and says to pick one first", async () => {
    const user = userEvent.setup();
    renderScenario(<DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const table = tableNamed("Prospects");
    const [first, second] = [openingRow(0), openingRow(1)];
    fireEvent.click(within(table).getByRole("checkbox", { name: `Select row ${first.company}` }));
    fireEvent.click(within(table).getByRole("checkbox", { name: `Select row ${second.company}` }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    fireEvent.click(within(bar).getByRole("button", { name: "Hand over" }));
    expect((await within(bar).findByRole("alert")).textContent).toContain(NO_REP_PICKED);
    const rep = PROSPECT_REPS.find((each) => each.fullName !== first.owner && each.fullName !== second.owner)?.fullName ?? "";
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
    renderScenario(<DataTableScenario23Example openingSize={OPENING} fullSize={FULL} />);
    const first = openingRow(0);
    fireEvent.click(within(tableNamed("Prospects")).getByRole("button", { name: `Open ${first.company}` }));
    const sheet = await screen.findByRole("dialog", { name: first.company });
    expect(within(sheet).getByText(first.email)).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("tones and moves prospects as the list says", () => {
    const [row] = prospectRows(OPENING);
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
    expect(handedOver([row], new Set([row.id]), "Aisyah").at(0)).toMatchObject({ owner: "Aisyah", stage: "handed-over" });
    expect(handedOver([row], new Set(), "Aisyah").at(0)).toBe(row);
    expect(prospectSheetFor(new ProspectBook([], (): void => undefined), "missing")).toBeNull();
    render(<ProspectSheet prospect={{ ...row, lists: [] }} />);
    expect(screen.getByText("None")).toBeDefined();
    render(<ProspectSheet prospect={{ ...row, lists: ["Q1 outreach", "Dormant"] }} />);
    expect(screen.getByText("Q1 outreach, Dormant")).toBeDefined();
  });
});
