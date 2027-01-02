import type { GridSort } from "@repo/contracts";
// @vitest-environment jsdom
// Scenario 4, SLO Reliability Index, used: the band of counts by state follows the search, the objective and window
// override reads every SLO measured again by the API, the least budget sorts first, a cell edit of an objective or a
// window is saved and measured again, a row's menu mutes and deletes an SLO (with Undo), the detail panel opens the
// trend, and axe finds nothing serious.
import { type SloRow, SloRowSchema } from "@repo/contracts/showcase";
import type { GridCellEditCommand } from "@repo/ui-kit-logic";
import type { GridCommandPort, GridRowActionCommand } from "@repo/ui/components/data-table";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  changeSlo,
  DataTableScenario04Example,
  levelSorting,
  objectiveOf,
  SLO_DATASET,
  type SloCommand,
  type SloUndo,
  sloWrites,
  stateFigures,
  stateTone,
  undoCommand,
  undoMessage,
  whatIfOf,
  windowOf,
  withSlo,
} from "@/features/showcase/examples/data-table/data-table-scenario-04";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, slosUnder, storedApi, storedDataset, storedRows } from "./data-table-scenario-api";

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
    const expected = slosUnder(SLOS, { objective: 99.95, window: "7d" }).map((row) => SloRowSchema.parse(row));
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
    const [expected] = slosUnder([slo], { objective: 95 }).map((row) => SloRowSchema.parse(row));
    await waitFor((): void => {
      expect(objective().textContent).toBe("95%");
    });
    await waitFor((): void => {
      expect(cellOf(slo.id, "state").textContent).toContain(STATE_LABELS.get(expected?.state ?? ""));
    });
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
  it("name a tone by the state, and read the controls' pressed values", () => {
    const slo = firstSlo();
    expect(stateTone({ ...slo, state: "exhausted" })).toBe("danger");
    expect(stateTone({ ...slo, state: "at-risk" })).toBe("warning");
    expect(stateTone({ ...slo, state: "healthy" })).toBe("success");
    expect(objectiveOf("99.9")).toBe(99.9);
    expect(objectiveOf("as-set")).toBeNull();
    expect(windowOf("28d")).toBe("28d");
    expect(windowOf("as-set")).toBeNull();
  });

  it("send the override as the API's what-if, and sort the trend by the level", () => {
    expect(whatIfOf({ objective: null, window: null })).toEqual({});
    expect(whatIfOf({ objective: 99.9, window: "7d" })).toEqual({ objective: 99.9, window: "7d" });
    const trend: GridSort = { field: "dailyLevels", direction: "desc", nulls: "last" };
    expect(levelSorting([trend, { ...trend, field: "level" }])).toEqual([{ ...trend, field: "level" }]);
    expect(levelSorting([{ ...trend, field: "name" }])).toEqual([{ ...trend, field: "name" }]);
  });

  it("count the SLOs by state from the API's groups, the total over every state", () => {
    const kpis = showcaseKpisOf(storedDataset(SLO_DATASET).meta.kpis);
    const groups = new Map([
      ["exhausted", { rowCount: 2, figures: new Map() }],
      ["healthy", { rowCount: 5, figures: new Map() }],
    ]);
    const counted = new Map(stateFigures(kpis, groups).map((kpi) => [kpi.id, kpi.value.current]));
    expect(counted).toEqual(
      new Map([
        ["slos", 7],
        ["exhausted", 2],
        ["at-risk", 0],
        ["healthy", 5],
      ]),
    );
    const [first] = kpis;
    if (first === undefined) throw new Error("no KPIs");
    const other = { id: "other", label: "Other", format: first.format, value: first.value };
    expect(stateFigures([other], groups)).toEqual([other]);
  });

  it("write an objective, a window, a mute, a delete and its Undo, and nothing for another cell or value", () => {
    /** An edit of row r1. */
    const edit = (columnId: string, value: string | number): GridCellEditCommand => ({
      type: "cell.edit",
      commandId: "c1",
      rowId: "r1",
      columnId,
      value,
      previous: null,
      origin: "edit",
    });
    const row = { datasetId: SLO_DATASET, rowId: "r1" };
    expect(sloWrites(edit("objective", 99.5))).toEqual([
      { ...row, columnId: "objective", changes: { objective: 99.5 }, version: null },
    ]);
    expect(sloWrites(edit("window", "7d"))).toEqual([{ ...row, columnId: "window", changes: { window: "7d" }, version: null }]);
    expect([sloWrites(edit("objective", 100)), sloWrites(edit("window", "1y")), sloWrites(edit("name", "x"))]).toEqual([
      null,
      null,
      null,
    ]);
    expect(sloWrites({ type: "mute-slo", commandId: "c1", rowId: "r1", muted: true })).toEqual([
      { ...row, changes: { muted: true }, version: null },
    ]);
    expect(sloWrites({ type: "delete-slo", commandId: "c1", rowId: "r1" })).toEqual([{ kind: "remove", ...row, version: null }]);
    expect(sloWrites({ type: "restore-slo", commandId: "c1", rowId: "r1" })).toEqual([{ kind: "restore", ...row }]);
    const action: GridRowActionCommand = { type: "row.action", commandId: "c1", rowId: "r1", actionId: "mute" };
    expect(sloWrites(action)).toBeNull();
  });

  it("word the notice and take the change back", () => {
    const deleted: SloUndo = { kind: "delete", rowId: "r1", name: "Login" };
    const muted: SloUndo & { readonly kind: "mute" } = { kind: "mute", rowId: "r1", name: "Login", muted: true };
    expect([undoMessage(deleted), undoMessage(muted), undoMessage({ ...muted, muted: false })]).toEqual([
      "Login deleted.",
      "Login muted.",
      "Login unmuted.",
    ]);
    expect(undoCommand(deleted)).toMatchObject({ type: "restore-slo", rowId: "r1" });
    expect(undoCommand(muted)).toMatchObject({ type: "mute-slo", rowId: "r1", muted: false });
  });

  it("leave a row that holds no SLO, and offer no Undo for a change the API refused", async () => {
    const act = vi.fn();
    withSlo({ original: { id: "x" } }, act);
    expect(act).not.toHaveBeenCalled();
    const refused: GridCommandPort<SloCommand> = {
      execute: async (command) => ({ kind: "rejected", commandId: command.commandId, reason: "No", issues: [] }),
    };
    const onDone = vi.fn();
    await changeSlo(
      refused,
      { type: "delete-slo", commandId: "c1", rowId: "r1" },
      { kind: "delete", rowId: "r1", name: "x" },
      onDone,
    );
    expect(onDone).not.toHaveBeenCalled();
  });
});
