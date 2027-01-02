// @vitest-environment jsdom
// Scenario 14, Strategy Scorecard, used: the three-level tree with the perspectives open on their objectives, the band
// of key figures of every node, a KPI's score entered in its cell (the API scoring the nodes above it and the overall
// score again), a KPI's menu that scores it another way (with Undo), the side sheet that checks a
// node's children's weights, the tree and board helpers; axe finds nothing serious.
import { type StrategyScorecardRow, StrategyScorecardRowSchema } from "@repo/contracts/showcase";
import type { GridCommandPort, GridRowActionCommand } from "@repo/ui/components/data-table";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  DataTableScenario14Example,
  latestOf,
  type ScorecardCommand,
  scorecardFigures,
  scorecardWrites,
  scoreKpi,
  scoringLabel,
  STRATEGY_DATASET,
  WeightNote,
  weightTotal,
} from "@/features/showcase/examples/data-table/data-table-scenario-14";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedDataset, storedRows } from "./data-table-scenario-api";
import { exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

const ROWS = storedRows(STRATEGY_DATASET, StrategyScorecardRowSchema);

/** The first row of `kind` in the dataset. */
function firstOf(kind: StrategyScorecardRow["kind"]): StrategyScorecardRow {
  const row = ROWS.find((candidate): boolean => candidate.kind === kind);
  if (row === undefined) throw new Error(`no ${kind}`);
  return row;
}

/** Whether a row of the grid shows `name`. */
function shown(name: string): boolean {
  return screen.queryAllByRole("row").some((row): boolean => row.textContent.includes(name));
}

/** The table cell of a node's column. */
function cellOf(id: string, column: string): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`tr[data-row-id="${id}"] > td[data-column-id="${column}"]`);
  if (cell === null) throw new Error(`no cell ${id}/${column}`);
  return cell;
}

/** The figure a key figure's card shows. */
function figure(id: string): string {
  return document.querySelector(`[data-kpi-id="${id}"]`)?.textContent ?? "";
}

/** A row action's command for the KPI `rowId`. */
function command(actionId: string, rowId: string): GridRowActionCommand {
  return { type: "row.action", commandId: "c1", actionId, rowId };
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

describe("DataTableScenario14Example", () => {
  installJsdomUiShims();

  it("opens on the perspectives and their objectives under the key figures, with no serious accessibility issue", async () => {
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    expect(screen.getByRole("treegrid", { name: "Strategy scorecard" })).toBeTruthy();
    const band = screen.getByRole("region", { name: "Key figures of the scorecard" });
    expect(within(band).getByText("Overall score")).toBeTruthy();
    expect(document.querySelector('[data-kpi-id="kpis"]')?.textContent).toContain("30");
    await waitFor((): void => {
      for (const row of ROWS.filter((candidate): boolean => candidate.kind !== "kpi")) expect(shown(row.name)).toBe(true);
    });
    expect(shown(firstOf("kpi").name)).toBe(false);
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("exports the open rows, the perspectives with their objectives under them, as an Excel workbook", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example exportSink={sink} />);
    const open = ROWS.filter((row): boolean => row.kind !== "kpi").length;
    const { file, message } = await exportFile(user, sink, "Excel (XLSX)");
    expect(file?.name).toBe("Strategy scorecard.xlsx");
    expect(file?.mediaType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(message).toBe(`Saved Strategy scorecard.xlsx with ${String(open)} rows.`);
  });

  it("opens an objective on its KPIs", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    const objective = firstOf("objective");
    await user.click(await screen.findByRole("button", { name: new RegExp(`^Expand ${objective.name}`) }));
    await waitFor((): void => {
      for (const kpi of ROWS.filter((row): boolean => row.parentId === objective.id)) expect(shown(kpi.name)).toBe(true);
    });
  });

  it("scores a KPI another way from its menu, and puts it back with Undo", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    const objective = firstOf("objective");
    const kpi = firstOf("kpi");
    await user.click(await screen.findByRole("button", { name: new RegExp(`^Expand ${objective.name}`) }));
    const other = kpi.scoring === "Binary" ? "linear" : "pass or fail";
    await user.click(await screen.findByRole("button", { name: `Actions for ${kpi.name}` }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(2);
    await user.click(within(menu).getByRole("menuitem", { name: `Score as ${other}` }));
    const notice = await screen.findByRole("status", { name: "" });
    expect(notice.textContent).toContain(`${kpi.name} is scored another way.`);
    await user.click(within(notice).getByRole("button", { name: "Undo" }));
    expect(screen.queryByText(`${kpi.name} is scored another way.`)).toBeNull();
  });

  it("enters a KPI's score in its cell, and the API scores its objective, perspective and the overall score again", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    const objective = firstOf("objective");
    const kpi = firstOf("kpi");
    await waitFor((): void => {
      expect(figure("overall")).toContain("61.5");
    });
    await user.dblClick(cellOf(objective.id, "score"));
    expect(within(cellOf(objective.id, "score")).queryByRole("textbox")).toBeNull();
    await user.click(await screen.findByRole("button", { name: new RegExp(`^Expand ${objective.name}`) }));
    await waitFor((): void => {
      expect(shown(kpi.name)).toBe(true);
    });
    await user.dblClick(cellOf(kpi.id, "score"));
    await user.keyboard("{Control>}a{/Control}101{Enter}");
    expect(within(cellOf(kpi.id, "score")).getByRole("textbox").getAttribute("aria-invalid")).toBe("true");
    await user.keyboard("{Control>}a{/Control}98{Enter}");
    await waitFor((): void => {
      expect(cellOf(kpi.id, "score").textContent).toContain("98");
    });
    await waitFor((): void => {
      expect(cellOf(kpi.id, "score").textContent).toContain("98");
    });
    await waitFor((): void => {
      expect(cellOf(objective.id, "score").textContent).toContain("75.6");
    });
    await waitFor((): void => {
      expect(figure("overall")).not.toContain("61.5");
    });
  });

  it("opens a perspective in the side sheet, with its objectives' weights checked against 100 %", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    const perspective = firstOf("perspective");
    await user.click(screen.getByRole("button", { name: `Open ${perspective.name}` }));
    const sheet = await screen.findByRole("dialog", { name: perspective.name });
    const parts = await within(sheet).findByRole("region", { name: "Children and weights" });
    const objectives = ROWS.filter((row): boolean => row.parentId === perspective.id);
    expect(within(parts).getAllByRole("listitem")).toHaveLength(objectives.length);
    expect(within(parts).getByText("Weights total 100 %.")).toBeTruthy();
  });

  it("opens an objective in the side sheet with its KPIs", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    const objective = firstOf("objective");
    await user.click(await screen.findByRole("button", { name: `Open ${objective.name}` }));
    const sheet = await screen.findByRole("dialog", { name: objective.name });
    const parts = await within(sheet).findByRole("region", { name: "Children and weights" });
    expect(within(parts).getByRole("heading").textContent).toContain("KPIs, weighted into the score of");
    expect(within(parts).getAllByRole("listitem")).toHaveLength(
      ROWS.filter((row): boolean => row.parentId === objective.id).length,
    );
  });

  it("says when the weights under a node do not total 100 %", () => {
    render(<WeightNote total={90} />);
    expect(screen.getByRole("note").textContent).toBe("Weights total 90 %, not 100 %.");
  });

  it("opens a KPI in the side sheet with how it is scored, and no children", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    const objective = firstOf("objective");
    const kpi = firstOf("kpi");
    await user.click(await screen.findByRole("button", { name: new RegExp(`^Expand ${objective.name}`) }));
    await user.click(await screen.findByRole("button", { name: `Open ${kpi.name}` }));
    const sheet = await screen.findByRole("dialog", { name: kpi.name });
    expect(await within(sheet).findByText("Scoring")).toBeTruthy();
    expect(within(sheet).queryByRole("region", { name: "Children and weights" })).toBeNull();
  });

  it("totals weights, and writes a KPI's scoring", () => {
    const perspectives = ROWS.filter((row): boolean => row.parentId === null);
    expect(weightTotal(perspectives)).toBe(100);
    expect(weightTotal([])).toBe(0);
    expect(latestOf([])).toBe(0);
    expect(latestOf([4, 5])).toBe(5);
    expect(scoringLabel(null)).toBe("");
    expect(scoringLabel("Binary")).toBe("Pass or fail");
    expect(weightTotal(perspectives.slice(1))).toBeLessThan(100);

    const kpi = firstOf("kpi");
    expect(scorecardWrites({ type: "score-kpi", commandId: "c1", rowId: kpi.id, scoring: "Threshold" })).toEqual([
      { datasetId: STRATEGY_DATASET, rowId: kpi.id, changes: { scoring: "Threshold" }, version: null },
    ]);
    expect(scorecardWrites(command("Threshold", kpi.id))).toBeNull();
    const edit = (columnId: string, value: number): ScorecardCommand => ({
      type: "cell.edit",
      commandId: "c2",
      rowId: kpi.id,
      columnId,
      value,
      previous: kpi.score,
      origin: "edit",
    });
    expect(scorecardWrites(edit("score", 40))).toEqual([
      { datasetId: STRATEGY_DATASET, rowId: kpi.id, columnId: "score", changes: { score: 40 }, version: null },
    ]);
    expect(scorecardWrites(edit("score", 140))).toBeNull();
    expect(scorecardWrites(edit("weight", 40))).toBeNull();
  });

  it("scores only a KPI, and offers no Undo for a change the API refused", async () => {
    const execute = vi.fn<GridCommandPort<ScorecardCommand>["execute"]>(async (sent) => ({
      kind: "rejected",
      commandId: sent.commandId,
      reason: "No",
      issues: [],
    }));
    const onScored = vi.fn();
    await scoreKpi({ execute }, firstOf("objective"), "Linear", onScored);
    await scoreKpi({ execute }, null, "Linear", onScored);
    expect(execute).not.toHaveBeenCalled();
    await scoreKpi({ execute }, firstOf("kpi"), "Linear", onScored);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(onScored).not.toHaveBeenCalled();
  });

  it("reads the key figures from the API's groups by kind, and leaves a figure it does not know as the API sent it", () => {
    const [first] = showcaseKpisOf(storedDataset(STRATEGY_DATASET).meta.kpis);
    if (first === undefined) throw new Error("no figures");
    const unknown = { ...first, id: "elsewhere" };
    const [overall, offTrack, count, kept] = scorecardFigures(
      [...showcaseKpisOf(storedDataset(STRATEGY_DATASET).meta.kpis), unknown],
      new Map([
        [
          "perspective",
          {
            rowCount: 4,
            figures: new Map([
              ["offTrackKpis:sum", 6],
              ["score:weightedAverage", 64.25],
            ]),
          },
        ],
        ["kpi", { rowCount: 30, figures: new Map() }],
      ]),
    );
    expect(scorecardFigures([first], new Map()).at(0)?.value.current).toBe(first.id === "kpis" ? 0 : first.value.current);
    expect(overall?.id).toBe("overall");
    expect(overall?.value.current).toBe(64.25);
    expect(offTrack?.value.current).toBe(6);
    expect(count?.value.current).toBe(30);
    expect(kept).toBe(unknown);
  });
});
