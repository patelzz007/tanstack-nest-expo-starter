// @vitest-environment jsdom
// Scenario 4, SLO Reliability Index, used: the band of counts by state follows the search, the objective and window
// override recompute every SLO, the least budget sorts first, a row's menu mutes and deletes an SLO (with Undo), the
// detail panel opens the trend, and axe finds nothing serious.
import { type SloRow, SloRowSchema } from "@repo/contracts/showcase";
import type { GridRowActionCommand } from "@repo/ui/components/data-table";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  SLO_DATASET,
  DataTableScenario04Example,
  edited,
  objectiveOf,
  overridden,
  sloBoardAfter,
  sloChangeOf,
  stateOf,
  stateTone,
  undoMessage,
  windowDays,
  windowOf,
  type SloBoard,
} from "@/features/showcase/examples/data-table/data-table-scenario-04";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";

const SLOS = storedRows(SLO_DATASET, SloRowSchema);

/** The first SLO of the list. */
function firstSlo(): SloRow {
  const first = SLOS.at(0);
  if (first === undefined) throw new Error("no SLOs");
  return first;
}

/** The SLO with the least budget left, which the table opens on. */
function leastBudget(): SloRow {
  const least = SLOS.toSorted((left, right) => left.budgetLeft - right.budgetLeft).at(0);
  if (least === undefined) throw new Error("no SLOs");
  return least;
}

/** The figure a KPI card of the band shows. */
function figure(id: string): string {
  const card = document.querySelector(`[data-kpi-id="${id}"]`);
  if (card === null) throw new Error(`no KPI ${id}`);
  return card.textContent;
}

/** What the state column calls each state. */
const STATE_LABELS = new Map([
  ["exhausted", "Exhausted"],
  ["at-risk", "At risk"],
  ["healthy", "Healthy"],
]);

/** The table cell of an SLO's column. */
function cellOf(id: string, column: string): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`tr[data-row-id="${id}"] > td[data-column-id="${column}"]`);
  if (cell === null) throw new Error(`no cell ${id}/${column}`);
  return cell;
}

/** The body rows drawn. */
function bodyRows(): readonly HTMLElement[] {
  return screen.getAllByRole("row").filter((row) => row.getAttribute("data-row-id") !== null);
}

/** The body row of an SLO, or null when it is not drawn. */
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

describe("DataTableScenario04Example", () => {
  installJsdomUiShims();

  it("draws the SLOs, least budget first, with counts by state and no serious accessibility issue", async () => {
    await renderOver(storedApi(SLO_DATASET), <DataTableScenario04Example />);
    expect(screen.getByRole("grid", { name: "Service-level objectives" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "SLOs by state" })).toBeTruthy();
    expect(figure("slos")).toContain(String(SLOS.length));
    expect(figure("exhausted")).toContain(String(SLOS.filter((slo) => slo.state === "exhausted").length));
    expect(bodyRows().at(0)?.getAttribute("data-row-id")).toBe(leastBudget().id);
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("counts only the SLOs the search leaves", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SLO_DATASET), <DataTableScenario04Example />);
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), firstSlo().name);
    await waitFor((): void => {
      expect(bodyRows().length).toBeLessThan(SLOS.length);
    });
    expect(figure("slos")).toContain(String(bodyRows().length));
  });

  it("shows one state at a time from the state presets, and every SLO when the pressed one is pressed again", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SLO_DATASET), <DataTableScenario04Example />);
    const states = screen.getByRole("group", { name: "SLO state" });
    const exhausted = SLOS.filter((slo) => slo.state === "exhausted");
    await user.click(within(states).getByRole("button", { name: "Exhausted" }));
    await waitFor((): void => {
      expect(
        bodyRows()
          .map((row) => row.getAttribute("data-row-id"))
          .toSorted(),
      ).toEqual(exhausted.map((slo) => slo.id).toSorted());
    });
    expect(figure("slos")).toContain(String(exhausted.length));
    expect(within(states).getByRole("button", { name: "Exhausted" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(within(states).getByRole("button", { name: "Healthy" }));
    await waitFor((): void => {
      expect(bodyRows()).toHaveLength(SLOS.filter((slo) => slo.state === "healthy").length);
    });
    await user.click(within(states).getByRole("button", { name: "Healthy" }));
    await waitFor((): void => {
      expect(bodyRows()).toHaveLength(SLOS.length);
    });
  });

  it("sets one objective and one window for every SLO, and recomputes the budget and the band", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SLO_DATASET), <DataTableScenario04Example />);
    await user.click(screen.getByRole("button", { name: "99.95%" }));
    await user.click(screen.getByRole("button", { name: "7d" }));
    const expected = SLOS.map((slo) => overridden(slo, { objective: 99.95, window: "7d" }));
    await waitFor((): void => {
      expect(figure("exhausted")).toContain(String(expected.filter((slo) => slo.state === "exhausted").length));
    });
    expect(rowOf(firstSlo().id)?.textContent).toContain("99.95%");
    expect(rowOf(firstSlo().id)?.textContent).toContain("7d");
    await user.click(screen.getByRole("button", { name: "7d" }));
    expect(screen.getByRole("button", { name: "7d" }).getAttribute("aria-pressed")).toBe("true");
    for (const button of screen.getAllByRole("button", { name: "As set" })) await user.click(button);
    await waitFor((): void => {
      expect(rowOf(firstSlo().id)?.textContent).toContain(firstSlo().window);
    });
  });

  it("edits one SLO's own objective and window in their cells, refuses a 100 % objective, and locks them under the override", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SLO_DATASET), <DataTableScenario04Example />);
    const slo = leastBudget();
    const objective = (): HTMLElement => cellOf(slo.id, "objective");
    await user.dblClick(objective());
    const input = within(objective()).getByRole("textbox");
    await user.keyboard("{Control>}a{/Control}100{Enter}");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    await user.keyboard("{Control>}a{/Control}95{Enter}");
    const expected = overridden(slo, { objective: 95, window: null });
    await waitFor((): void => {
      expect(objective().textContent).toBe("95%");
    });
    expect(cellOf(slo.id, "state").textContent).toContain(STATE_LABELS.get(expected.state));
    await user.dblClick(cellOf(slo.id, "window"));
    await user.click(await screen.findByRole("option", { name: "90d" }));
    await waitFor((): void => {
      expect(cellOf(slo.id, "window").textContent).toContain("90d");
    });
    await user.click(screen.getByRole("button", { name: "Undo edit" }));
    await waitFor((): void => {
      expect(cellOf(slo.id, "window").textContent).toContain(slo.window);
    });
    await user.click(screen.getByRole("button", { name: "99.95%" }));
    await user.dblClick(objective());
    expect(within(objective()).queryByRole("textbox")).toBeNull();
  });

  it("sorts the trend by the measured level", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SLO_DATASET), <DataTableScenario04Example />);
    const header = screen.getByRole("columnheader", { name: /^90 days/u });
    await user.click(within(header).getByRole("button", { name: /^90 days/u }));
    await waitFor((): void => {
      expect(header.getAttribute("aria-sort")).toBe("descending");
    });
    const best = SLOS.toSorted((left, right) => right.level - left.level).at(0);
    expect(bodyRows().at(0)?.getAttribute("data-row-id")).toBe(best?.id);
  });

  it("mutes an SLO from its menu with Undo, then deletes it and puts it back", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SLO_DATASET), <DataTableScenario04Example />);
    const slo = SLOS.find((candidate) => !candidate.muted) ?? firstSlo();
    await user.click(screen.getByRole("button", { name: `Actions for ${slo.name}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Mute alerts" }));
    await waitFor((): void => {
      expect(rowOf(slo.id)?.textContent).toContain("Muted");
    });
    expect(screen.getByText(`${slo.name} muted.`)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor((): void => {
      expect(rowOf(slo.id)?.textContent).not.toContain("Muted");
    });

    await user.click(screen.getByRole("button", { name: `Actions for ${slo.name}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Delete" }));
    await waitFor((): void => {
      expect(rowOf(slo.id)).toBeNull();
    });
    expect(screen.getByText(`${slo.name} deleted.`)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor((): void => {
      expect(rowOf(slo.id)).not.toBeNull();
    });
  });

  it("unmutes a muted SLO", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SLO_DATASET), <DataTableScenario04Example />);
    const slo = SLOS.find((candidate) => candidate.muted) ?? firstSlo();
    const row = rowOf(slo.id);
    if (!(row instanceof HTMLElement)) throw new Error("no row");
    // Two SLOs may share a name, so the menu is found in the row.
    await user.click(within(row).getByRole("button", { name: `Actions for ${slo.name}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Unmute alerts" }));
    expect(await screen.findByText(`${slo.name} unmuted.`)).toBeTruthy();
  });

  it("opens an SLO's detail panel on its 90-day trend", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(SLO_DATASET), <DataTableScenario04Example />);
    const slo = leastBudget();
    await user.click(screen.getByRole("button", { name: `Show details for ${slo.name}` }));
    expect(await screen.findByText(/Daily level over 90 days/u)).toBeTruthy();
    expect(screen.getByText("Error budget")).toBeTruthy();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });
});

describe("the SLO rules", () => {
  it("name a state by the budget left, and a tone by the state", () => {
    expect(stateOf(0)).toBe("exhausted");
    expect(stateOf(10)).toBe("at-risk");
    expect(stateOf(60)).toBe("healthy");
    const slo = firstSlo();
    expect(stateTone({ ...slo, state: "exhausted" })).toBe("danger");
    expect(stateTone({ ...slo, state: "at-risk" })).toBe("warning");
    expect(stateTone({ ...slo, state: "healthy" })).toBe("success");
    expect([windowDays("7d"), windowDays("28d"), windowDays("30d"), windowDays("90d")]).toEqual([7, 28, 30, 90]);
  });

  it("recompute an SLO under the override, and leave it alone without one", () => {
    const slo = firstSlo();
    expect(overridden(slo, { objective: null, window: null })).toBe(slo);
    const week = slo.dailyLevels.slice(-7);
    const level = overridden(slo, { objective: null, window: "7d" }).level;
    expect(level).toBeCloseTo(week.reduce((sum, day) => sum + day, 0) / 7, 3);
    expect(overridden({ ...slo, dailyLevels: slo.dailyLevels.map(() => 100) }, { objective: 99, window: null })).toMatchObject({
      level: 100,
      budgetLeft: 100,
      state: "healthy",
    });
    expect(overridden(slo, { objective: 100, window: null })).toMatchObject({ budgetLeft: 0, state: "exhausted" });
    expect(objectiveOf("99.9")).toBe(99.9);
    expect(objectiveOf("as-set")).toBeNull();
    expect(windowOf("28d")).toBe("28d");
    expect(windowOf("as-set")).toBeNull();
  });

  it("change the board, and ignore a change with nothing to act on", () => {
    const board: SloBoard = { slos: SLOS, last: null, override: { objective: null, window: null } };
    expect(sloBoardAfter(board, { kind: "mute", id: "none" })).toBe(board);
    expect(sloBoardAfter(board, { kind: "delete", id: "none" })).toBe(board);
    expect(sloBoardAfter(board, { kind: "undo" })).toBe(board);
    const slo = firstSlo();
    const muted = sloBoardAfter(board, { kind: "mute", id: slo.id });
    expect(undoMessage({ kind: "mute", slo: { ...slo, muted: false } })).toBe(`${slo.name} muted.`);
    expect(sloBoardAfter(muted, { kind: "undo" }).slos.at(0)).toEqual(slo);
    /** A row action's command on row r1. */
    const command = (actionId: string): GridRowActionCommand => ({ type: "row.action", commandId: "c1", rowId: "r1", actionId });
    expect(sloChangeOf(command("delete"))).toEqual({ kind: "delete", id: "r1" });
    expect(sloChangeOf(command("unmute"))).toEqual({ kind: "mute", id: "r1" });
  });

  it("edit an SLO's own objective or window, and keep it for a value that is neither", () => {
    const slo = firstSlo();
    /** An edit of the first SLO. */
    const edit = (columnId: string, value: string | number): SloRow =>
      edited(slo, { rowId: slo.id, columnId, value, previous: null, origin: "edit" });
    expect(edit("objective", 99.5)).toEqual(overridden(slo, { objective: 99.5, window: null }));
    expect(edit("window", "7d")).toEqual(overridden(slo, { objective: null, window: "7d" }));
    expect(edit("objective", 100)).toBe(slo);
    expect(edit("window", "1y")).toBe(slo);
    expect(edit("name", "x")).toBe(slo);
  });
});
