// @vitest-environment jsdom
// Scenario 2, Regional Store P&L, used: the region cards, "show down to" a level, a row opened by hand, siblings
// sorted by profit, the side sheet's three tabs for a region and for a store, and axe finds nothing serious.
import { type RegionalStoreRow, RegionalStoreRowSchema } from "@repo/contracts/showcase";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  REGIONAL_STORE_DATASET,
  attainmentTone,
  changeScaleOf,
  changeScalesOf,
  DataTableScenario02Example,
  expandedTo,
  levelOf,
  storeTree,
} from "@/features/showcase/examples/data-table/data-table-scenario-02";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";

const NODES = storedRows(REGIONAL_STORE_DATASET, RegionalStoreRowSchema);

/** The first node at `depth`. */
function firstAt(depth: number): RegionalStoreRow {
  const node = NODES.find((candidate) => candidate.depth === depth);
  if (node === undefined) throw new Error(`no node at depth ${String(depth)}`);
  return node;
}

/** The body row of `id`, or null when it is not drawn. */
function rowOf(id: string): Element | null {
  return document.querySelector(`tr[data-row-id="${id}"]`);
}

/** Whether the level button `label` is pressed. */
function pressed(label: string): string | null {
  return screen.getByRole("button", { name: label }).getAttribute("aria-pressed");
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

describe("DataTableScenario02Example", () => {
  installJsdomUiShims();

  it("draws Malaysia and its regions, a card per region, and no serious accessibility issue", async () => {
    await renderOver(storedApi(REGIONAL_STORE_DATASET), <DataTableScenario02Example />);
    expect(screen.getByRole("treegrid", { name: "Store profit and loss by geography" })).toBeTruthy();
    const band = screen.getByRole("region", { name: "Revenue against plan, by region" });
    const regions = NODES.filter((node) => node.level === "region");
    expect(within(band).getAllByRole("listitem")).toHaveLength(regions.length);
    for (const region of regions) expect(rowOf(region.id)).not.toBeNull();
    expect(rowOf(firstAt(2).id)).toBeNull();
    expect(pressed("Regions")).toBe("true");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("opens the tree down to the level chosen, and keeps it when the pressed level is pressed again", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(REGIONAL_STORE_DATASET), <DataTableScenario02Example />);
    await user.click(screen.getByRole("button", { name: "States" }));
    await waitFor((): void => {
      expect(rowOf(firstAt(2).id)).not.toBeNull();
    });
    expect(rowOf(firstAt(3).id)).toBeNull();
    await user.click(screen.getByRole("button", { name: "States" }));
    expect(pressed("States")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Country" }));
    await waitFor((): void => {
      expect(rowOf(firstAt(1).id)).toBeNull();
    });
    await user.click(screen.getByRole("button", { name: "Expand all" }));
    await waitFor((): void => {
      expect(rowOf(firstAt(3).id)).not.toBeNull();
    });
    expect(pressed("Stores")).toBe("true");
  });

  it("opens one region by hand, which no level matches", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(REGIONAL_STORE_DATASET), <DataTableScenario02Example />);
    const region = firstAt(1);
    await user.click(screen.getByRole("button", { name: `Expand ${region.name}` }));
    const state = NODES.find((node) => node.parentId === region.id);
    await waitFor((): void => {
      expect(rowOf(state?.id ?? "")).not.toBeNull();
    });
    for (const label of ["Country", "Regions", "States", "Stores"]) expect(pressed(label)).toBe("false");
  });

  it("sorts the regions among themselves by profit", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(REGIONAL_STORE_DATASET), <DataTableScenario02Example />);
    const header = screen.getByRole("columnheader", { name: /^Profit/u });
    await user.click(within(header).getByRole("button", { name: /^Profit/u }));
    await waitFor((): void => {
      expect(header.getAttribute("aria-sort")).toBe("descending");
    });
    const best = NODES.filter((node) => node.level === "region").toSorted((left, right) => right.profit - left.profit);
    const drawn = screen
      .getAllByRole("row")
      .map((row) => row.getAttribute("data-row-id"))
      .filter((id) => best.some((region) => region.id === id));
    expect(drawn).toEqual(best.map((region) => region.id));
  });

  it("opens a region in the side sheet on its plan, profit and breakdown", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(REGIONAL_STORE_DATASET), <DataTableScenario02Example />);
    const region = firstAt(1);
    await user.click(screen.getByRole("button", { name: `Open ${region.name}` }));
    const dialog = await screen.findByRole("dialog", { name: region.name });
    expect(within(dialog).getByRole("tab", { name: "Plan" }).getAttribute("aria-selected")).toBe("true");
    expect(within(dialog).getByText("Revenue")).toBeTruthy();
    await user.click(within(dialog).getByRole("tab", { name: "Profit" }));
    expect(within(dialog).getByText("Last year")).toBeTruthy();
    await user.click(within(dialog).getByRole("tab", { name: "Breakdown" }));
    const states = NODES.filter((node) => node.parentId === region.id);
    const list = within(dialog).getByRole("list", { name: `Gain or loss below ${region.name}` });
    expect(within(list).getAllByRole("listitem")).toHaveLength(states.length);
    expect(await accessibilityViolations(dialog)).toEqual([]);
  });

  it("says a store has nothing below it", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(REGIONAL_STORE_DATASET), <DataTableScenario02Example />);
    await user.click(screen.getByRole("button", { name: "Stores" }));
    const store = firstAt(3);
    await user.click(await screen.findByRole("button", { name: `Open ${store.name}` }));
    const dialog = await screen.findByRole("dialog", { name: store.name });
    await user.click(within(dialog).getByRole("tab", { name: "Breakdown" }));
    expect(within(dialog).getByText(`${store.name} is a single store, with nothing below it.`)).toBeTruthy();
  });
});

describe("the store tree", () => {
  it("nests the nodes by their parents, stopping below the store level", () => {
    const [country] = storeTree(NODES);
    expect(country?.name).toBe("Malaysia");
    expect(country?.children.length).toBe(NODES.filter((node) => node.depth === 1).length);
    const store = firstAt(3);
    const runaway = storeTree([
      { ...firstAt(0), id: "a", parentId: null },
      { ...store, id: "b", parentId: "a" },
      { ...store, id: "c", parentId: "b" },
      { ...store, id: "d", parentId: "c" },
      { ...store, id: "e", parentId: "d" },
    ]);
    expect(runaway.at(0)?.children.at(0)?.children.at(0)?.children.at(0)?.children).toEqual([]);
    expect(storeTree([firstAt(0)]).at(0)?.children).toEqual([]);
  });

  it("opens every node above a level, and names the level the open rows show", () => {
    expect(Object.keys(expandedTo(NODES, 1))).toEqual(["MY"]);
    expect(levelOf(NODES, expandedTo(NODES, 2))).toBe(2);
    expect(levelOf(NODES, {})).toBe(0);
    expect(levelOf(NODES, true)).toBe(3);
    expect(levelOf(NODES, { MY: false })).toBe(0);
    expect(levelOf(NODES, { [firstAt(1).id]: true })).toBeNull();
  });

  it("scales the gain or loss per level and tones the attainment", () => {
    expect(changeScaleOf(firstAt(0), changeScalesOf(NODES))).toBe(Math.abs(firstAt(0).profitChange) / 100);
    expect(changeScaleOf({ ...firstAt(0), depth: 9 }, changeScalesOf(NODES))).toBe(1);
    const node = firstAt(3);
    expect(attainmentTone({ ...node, attainment: 104 })).toBe("success");
    expect(attainmentTone({ ...node, attainment: 95 })).toBe("warning");
    expect(attainmentTone({ ...node, attainment: 70 })).toBe("danger");
  });
});
