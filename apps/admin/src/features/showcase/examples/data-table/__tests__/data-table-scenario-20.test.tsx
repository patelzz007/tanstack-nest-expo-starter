// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  DataTableScenario20Example,
  regionTone,
  SCALE_UP_ROWS,
} from "@/features/showcase/examples/data-table/data-table-scenario-20";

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

useScenarioHarness();

describe("scenario 20, Scale-up Index", () => {
  it("ranks the twelve seeded states, medals on the top three, under its two key figures", async () => {
    renderScenario(<DataTableScenario20Example />);
    const table = tableNamed("Scale-up index");
    expect(rowIds(table)).toEqual(SCALE_UP_ROWS.map((row) => row.id));
    const [first] = SCALE_UP_ROWS;
    expect(bodyCell(table, first?.id ?? "", "rank").textContent).toContain("1");
    expect(bodyCell(table, first?.id ?? "", "rank").textContent).toMatch(/gold medal/u);
    expect(kpiLabels("Scale-up index key figures")).toEqual(["scaleUps", "funding"]);
    expect(kpiTile("funding").textContent).toMatch(/RM/u);
    expect(screen.getByRole("columnheader", { name: "What the state offers" })).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("sorts by score, highest first, when its header is pressed, and keeps the rank and state pinned", () => {
    renderScenario(<DataTableScenario20Example />);
    const table = tableNamed("Scale-up index");
    fireEvent.click(within(table).getByRole("button", { name: /^Score/u }));
    const highestFirst = SCALE_UP_ROWS.toSorted((left, right) => right.score - left.score).map((row) => row.id);
    expect(rowIds(table)).toEqual(highestFirst);
    const [first] = SCALE_UP_ROWS;
    expect(bodyCell(table, first?.id ?? "", "rank").getAttribute("data-pinned")).toBe("start");
    expect(bodyCell(table, first?.id ?? "", "state").getAttribute("data-pinned")).toBe("start");
  });

  it("gives each region its own badge tone, and an unknown one a plain badge", () => {
    expect(regionTone("Central")).toBe("violet");
    expect(regionTone("Atlantis")).toBe("secondary");
  });
});
