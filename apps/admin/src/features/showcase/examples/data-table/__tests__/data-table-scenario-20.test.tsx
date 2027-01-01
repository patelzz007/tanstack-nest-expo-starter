// @vitest-environment jsdom
import { ScaleUpRowSchema } from "@repo/contracts/showcase";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  DataTableScenario20Example,
  regionTone,
  SCALE_UP_DATASET,
} from "@/features/showcase/examples/data-table/data-table-scenario-20";

import {
  bodyCell,
  kpiLabels,
  kpiTile,
  pageViolations,
  rowIds,
  tableNamed,
  useScenarioHarness,
} from "./data-table-scenario-16-30-harness";
import { lastQuery, renderOver, settle, storedApi, storedRows } from "./data-table-scenario-api";

useScenarioHarness();

/** The twelve states the API stores, in rank order. */
const STATES = storedRows(SCALE_UP_DATASET, ScaleUpRowSchema).toSorted((left, right) => left.rank - right.rank);

describe("scenario 20, Scale-up Index", () => {
  it("asks the API for the twelve states in rank order, medals on the top three, under its two key figures", async () => {
    const api = storedApi(SCALE_UP_DATASET);
    await renderOver(api, <DataTableScenario20Example />);
    expect(api.asked.at(0)).toEqual({
      datasetId: SCALE_UP_DATASET,
      query: {
        sorting: [{ field: "rank", direction: "asc", nulls: "last" }],
        filter: null,
        search: "",
        pagination: { kind: "offset", pageIndex: 0, pageSize: 100 },
        grouping: [],
      },
    });
    const table = tableNamed("Scale-up index");
    expect(rowIds(table)).toEqual(STATES.map((row) => row.id));
    const [first] = STATES;
    expect(bodyCell(table, first?.id ?? "", "rank").textContent).toContain("1");
    expect(bodyCell(table, first?.id ?? "", "rank").textContent).toMatch(/gold medal/u);
    expect(kpiLabels("Scale-up index key figures")).toEqual(["scaleUps", "funding"]);
    expect(kpiTile("funding").textContent).toMatch(/RM/u);
    expect(screen.getByRole("columnheader", { name: "What the state offers" })).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("asks for the highest score first when its header is pressed, and keeps the rank and state pinned", async () => {
    const api = storedApi(SCALE_UP_DATASET);
    await renderOver(api, <DataTableScenario20Example />);
    const table = tableNamed("Scale-up index");
    fireEvent.click(within(table).getByRole("button", { name: /^Score/u }));
    await settle((): void => {
      expect(lastQuery(api.asked)?.sorting).toEqual([{ field: "score", direction: "desc", nulls: "last" }]);
      expect(rowIds(table)).toEqual(STATES.toSorted((left, right) => right.score - left.score).map((row) => row.id));
    });
    const [first] = STATES;
    expect(bodyCell(table, first?.id ?? "", "rank").getAttribute("data-pinned")).toBe("start");
    expect(bodyCell(table, first?.id ?? "", "state").getAttribute("data-pinned")).toBe("start");
  });

  it("gives each region its own badge tone, and an unknown one a plain badge", () => {
    expect(regionTone("Central")).toBe("violet");
    expect(regionTone("Atlantis")).toBe("secondary");
  });
});
