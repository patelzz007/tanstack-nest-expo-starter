// @vitest-environment jsdom
// Scenario 14, Strategy Scorecard, used: the three-level tree with the perspectives open on their objectives, the band
// of key figures of every node, a KPI's menu that scores it another way (with Undo), the side sheet that checks a
// node's children's weights, the tree and board helpers; axe finds nothing serious.
import { type StrategyScorecardRow, StrategyScorecardRowSchema } from "@repo/contracts/showcase";
import type { GridRowActionCommand } from "@repo/ui/components/data-table";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  STRATEGY_DATASET,
  childrenByParent,
  DataTableScenario14Example,
  latestOf,
  scorecardBoardAfter,
  scorecardChangeOf,
  scoringLabel,
  strategyTree,
  WeightNote,
  weightTotal,
  type ScorecardBoard,
  scorecardFigures,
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
    for (const row of ROWS.filter((candidate): boolean => candidate.kind !== "kpi")) {
      expect(shown(row.name)).toBe(true);
    }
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
    await user.click(screen.getByRole("button", { name: new RegExp(`^Expand ${objective.name}`) }));
    for (const kpi of ROWS.filter((row): boolean => row.parentId === objective.id)) {
      expect(shown(kpi.name)).toBe(true);
    }
  });

  it("scores a KPI another way from its menu, and puts it back with Undo", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    const objective = firstOf("objective");
    const kpi = firstOf("kpi");
    await user.click(screen.getByRole("button", { name: new RegExp(`^Expand ${objective.name}`) }));
    const other = kpi.scoring === "Binary" ? "linear" : "pass or fail";
    await user.click(screen.getByRole("button", { name: `Actions for ${kpi.name}` }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(2);
    await user.click(within(menu).getByRole("menuitem", { name: `Score as ${other}` }));
    const notice = await screen.findByRole("status", { name: "" });
    expect(notice.textContent).toContain(`${kpi.name} is scored another way.`);
    await user.click(within(notice).getByRole("button", { name: "Undo" }));
    expect(screen.queryByText(`${kpi.name} is scored another way.`)).toBeNull();
  });

  it("opens a perspective in the side sheet, with its objectives' weights checked against 100 %", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    const perspective = firstOf("perspective");
    await user.click(screen.getByRole("button", { name: `Open ${perspective.name}` }));
    const sheet = await screen.findByRole("dialog", { name: perspective.name });
    const parts = within(sheet).getByRole("region", { name: "Children and weights" });
    const objectives = ROWS.filter((row): boolean => row.parentId === perspective.id);
    expect(within(parts).getAllByRole("listitem")).toHaveLength(objectives.length);
    expect(within(parts).getByText("Weights total 100 %.")).toBeTruthy();
  });

  it("opens an objective in the side sheet with its KPIs", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(STRATEGY_DATASET), <DataTableScenario14Example />);
    const objective = firstOf("objective");
    await user.click(screen.getByRole("button", { name: `Open ${objective.name}` }));
    const sheet = await screen.findByRole("dialog", { name: objective.name });
    const parts = within(sheet).getByRole("region", { name: "Children and weights" });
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
    await user.click(screen.getByRole("button", { name: new RegExp(`^Expand ${objective.name}`) }));
    await user.click(screen.getByRole("button", { name: `Open ${kpi.name}` }));
    const sheet = await screen.findByRole("dialog", { name: kpi.name });
    expect(within(sheet).getByText("Scoring")).toBeTruthy();
    expect(within(sheet).queryByRole("region", { name: "Children and weights" })).toBeNull();
  });

  it("builds the tree three levels deep, and leaves out what hangs below or off it", () => {
    const tree = strategyTree(ROWS);
    expect(tree.map((node): string => node.kind)).toEqual(["perspective", "perspective", "perspective", "perspective"]);
    expect(tree.flatMap((node) => node.subRows)).toHaveLength(9);
    expect(tree.flatMap((node) => node.subRows.flatMap((objective) => objective.subRows))).toHaveLength(30);
    const kpi = firstOf("kpi");
    const deeper = { ...kpi, id: "deeper", parentId: kpi.id };
    const orphan = { ...kpi, id: "orphan", parentId: "missing" };
    expect(strategyTree([...ROWS, deeper, orphan]).flatMap((node) => node.subRows.flatMap((o) => o.subRows))).toHaveLength(30);
    const kpis = strategyTree([...ROWS, deeper]).flatMap((node) => node.subRows.flatMap((o) => o.subRows));
    expect(kpis.every((node): boolean => node.subRows.length === 0)).toBe(true);
    const lonely = { ...firstOf("objective"), id: "lonely" };
    const objectives = strategyTree([...ROWS, lonely]).flatMap((node) => node.subRows);
    expect(objectives.find((node): boolean => node.id === "lonely")?.subRows).toEqual([]);
    expect(childrenByParent(ROWS).get("")).toHaveLength(4);
    expect(childrenByParent(ROWS).get(firstOf("kpi").id)).toBeUndefined();
  });

  it("totals weights, and changes the board only for a real change of a KPI's scoring", () => {
    const perspectives = ROWS.filter((row): boolean => row.parentId === null);
    expect(weightTotal(perspectives)).toBe(100);
    expect(weightTotal([])).toBe(0);
    expect(latestOf([])).toBe(0);
    expect(latestOf([4, 5])).toBe(5);
    expect(scoringLabel(null)).toBe("");
    expect(scoringLabel("Binary")).toBe("Pass or fail");
    expect(weightTotal(perspectives.slice(1))).toBeLessThan(100);

    const board: ScorecardBoard = { rows: ROWS, changed: null };
    const kpi = firstOf("kpi");
    const other = kpi.scoring === "Threshold" ? "Binary" : "Threshold";
    const changed = scorecardBoardAfter(board, { kind: "score", id: kpi.id, scoring: other });
    expect(changed.rows.find((row): boolean => row.id === kpi.id)?.scoring).toBe(other);
    expect(changed.changed).toEqual({ id: kpi.id, name: kpi.name, from: kpi.scoring });
    const undone = scorecardBoardAfter(changed, { kind: "undo" });
    expect(undone.rows.find((row): boolean => row.id === kpi.id)?.scoring).toBe(kpi.scoring);
    expect(undone.changed).toBeNull();

    expect(scorecardBoardAfter(board, { kind: "undo" })).toBe(board);
    expect(scorecardBoardAfter(board, { kind: "score", id: "missing", scoring: "Linear" })).toBe(board);
    expect(scorecardBoardAfter(board, { kind: "score", id: firstOf("objective").id, scoring: "Linear" })).toBe(board);
    if (kpi.scoring !== null) {
      expect(scorecardBoardAfter(board, { kind: "score", id: kpi.id, scoring: kpi.scoring })).toBe(board);
    }

    expect(scorecardChangeOf(command("Threshold", "K"))).toEqual({ kind: "score", id: "K", scoring: "Threshold" });
    expect(scorecardChangeOf(command("rescore", "K"))).toEqual({ kind: "score", id: "K", scoring: "Linear" });
  });

  it("works the key figures out over the rows, and leaves a figure it does not know as the API sent it", () => {
    const [first] = showcaseKpisOf(storedDataset(STRATEGY_DATASET).meta.kpis);
    if (first === undefined) throw new Error("no figures");
    const unknown = { ...first, id: "elsewhere" };
    const [overall, offTrack, count, kept] = scorecardFigures(
      [...showcaseKpisOf(storedDataset(STRATEGY_DATASET).meta.kpis), unknown],
      ROWS,
    );
    expect(overall?.id).toBe("overall");
    expect(offTrack?.value.current).toBe(
      ROWS.filter((row) => row.kind === "perspective").reduce((sum, row) => sum + row.offTrackKpis, 0),
    );
    expect(count?.value.current).toBe(ROWS.filter((row) => row.kind === "kpi").length);
    expect(kept).toBe(unknown);
  });
});
