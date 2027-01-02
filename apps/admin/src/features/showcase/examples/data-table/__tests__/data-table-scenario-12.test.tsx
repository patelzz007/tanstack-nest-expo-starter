// @vitest-environment jsdom
// Scenario 12, Freight & Cargo Services, used: the lane matrix with a split bar per lane on one shared scale, the key
// figures of the whole matrix, the busiest origin first, a sort by the origin's name and by a destination, and the side sheet
// that lists a port's lanes; axe finds nothing serious.
import { FREIGHT_PORTS, type FreightRow, FreightRowSchema } from "@repo/contracts/showcase";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  FREIGHT_DATASET,
  DataTableScenario12Example,
  laneScaleFrom,
  laneOf,
  laneTeu,
  totalScaleOf,
} from "@/features/showcase/examples/data-table/data-table-scenario-12";
import { showcaseColumnHintsOf } from "@/features/showcase/utils/showcase-presentation";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedDataset, storedRows } from "./data-table-scenario-api";

const ORIGINS = storedRows(FREIGHT_DATASET, FreightRowSchema);

/** The origin the dataset lists first, Port Klang. */
function firstOrigin(): FreightRow {
  const first = ORIGINS.at(0);
  if (first === undefined) throw new Error("no origins");
  return first;
}

/** The origins' names in the order the grid shows them: each data row holds its origin and its country. */
function shownOrigins(): string[] {
  return screen.getAllByRole("row").flatMap((row): string[] => {
    const text = row.textContent;
    const origin = ORIGINS.find((candidate): boolean => text.includes(`${candidate.origin}${candidate.country}`));
    return origin === undefined ? [] : [origin.origin];
  });
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error");
  // jsdom lays nothing out; a viewport wide and tall enough for the whole matrix lets the row and column windows draw
  // every origin and destination, as a large screen would.
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(800);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(4000);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 150, 40));
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe("DataTableScenario12Example", () => {
  installJsdomUiShims();

  it("draws the matrix with the key figures of every lane, and no serious accessibility issue", async () => {
    await renderOver(storedApi(FREIGHT_DATASET), <DataTableScenario12Example />);
    const grid = screen.getByRole("grid", { name: "Container lanes, origin by destination" });
    expect(grid).toBeTruthy();
    expect(screen.getByRole("region", { name: "Key figures of the lane matrix" })).toBeTruthy();
    const headhaul = ORIGINS.reduce((sum, row): number => sum + row.totalHeadhaul, 0);
    expect(document.querySelector('[data-kpi-id="headhaul"]')?.textContent).toContain(headhaul.toLocaleString("en-MY"));
    expect(document.querySelectorAll("[data-kpi-id]")).toHaveLength(3);
    const headers = within(grid)
      .getAllByRole("columnheader")
      .map((cell): string => cell.textContent);
    expect(headers.filter((text): boolean => FREIGHT_PORTS.some((port): boolean => text.startsWith(port.name)))).toHaveLength(
      FREIGHT_PORTS.length,
    );
    const lane = within(grid).getAllByRole("img", { name: /^Headhaul/ });
    expect(lane.length).toBeGreaterThan(0);
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("opens on the busiest origin first, and sorts by the origin's name", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(FREIGHT_DATASET), <DataTableScenario12Example />);
    const busiest = ORIGINS.toSorted((a, b): number => b.totalHeadhaul - a.totalHeadhaul).map((row): string => row.origin);
    expect(shownOrigins()).toEqual(busiest);

    await user.click(screen.getByRole("button", { name: /^Origin/ }));
    // The API sorts them.
    await waitFor((): void => {
      expect(shownOrigins()).toEqual(ORIGINS.map((row): string => row.origin).toSorted((a, b): number => a.localeCompare(b)));
    });
  });

  it("sorts by a destination's headhaul on the API, the port itself last", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(FREIGHT_DATASET), <DataTableScenario12Example />);

    await user.click(screen.getByRole("button", { name: /^Penang/ }));
    const toPenang = (row: FreightRow): number => row.lanes["MYPEN"]?.headhaul ?? -1;
    await waitFor((): void => {
      expect(shownOrigins()).toEqual(ORIGINS.toSorted((a, b): number => toPenang(b) - toPenang(a)).map((row) => row.origin));
    });
  });

  it("opens an origin's lanes with their rates and transit times in the side sheet", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(FREIGHT_DATASET), <DataTableScenario12Example />);
    const origin = firstOrigin();
    const opener = screen.getByRole("button", { name: `Open ${origin.origin}` });
    // Pinned at the row's end, so the button is in view however far the lanes scroll.
    expect(opener.closest("td")?.getAttribute("data-pinned")).toBe("end");
    await user.click(opener);
    const sheet = await screen.findByRole("dialog", { name: `Lanes from ${origin.origin}` });
    const lanes = within(sheet).getByRole("table", { name: `Lanes from ${origin.origin}` });
    expect(within(lanes).getAllByRole("row")).toHaveLength(FREIGHT_PORTS.length);
    expect(within(lanes).queryByRole("cell", { name: origin.origin })).toBeNull();
    expect(
      within(sheet).getByText(`9 lanes from ${origin.origin}, ${origin.country}. Volumes in TEU; rates per TEU.`),
    ).toBeTruthy();
  });

  it("finds each lane and no lane from a port to itself, on a scale that holds the busiest direction", () => {
    const origin = firstOrigin();
    expect(laneOf(origin, origin.id)).toBeNull();
    expect(laneOf(origin, "NOWHERE")).toBeNull();
    expect(laneTeu(origin, origin.id, "headhaul")).toBeNull();
    const open = Object.entries(origin.lanes).find(([, candidate]): boolean => candidate !== null);
    if (open === undefined) throw new Error("no lane");
    const [destination, teu] = open;
    expect(laneTeu(origin, destination, "headhaul")).toBe(teu?.headhaul);
    expect(laneTeu(origin, destination, "backhaul")).toBe(teu?.backhaul);
    const other = FREIGHT_PORTS.at(1);
    expect(other === undefined ? null : laneOf(origin, other.id)).not.toBeNull();
    const busiest = Math.max(
      ...ORIGINS.flatMap((row): number[] =>
        Object.values(row.lanes).flatMap((lane): number[] => (lane === null ? [] : [lane.headhaul, lane.backhaul])),
      ),
    );
    // The dataset's scale is the busiest direction rounded up to 500 TEU.
    const scale = laneScaleFrom(showcaseColumnHintsOf(storedDataset(FREIGHT_DATASET).meta.columns));
    expect(scale).toBe(Math.ceil(busiest / 500) * 500);
    expect(() => laneScaleFrom([])).toThrow("no scale for its lanes");
  });

  it("tints the totals up to the largest either way, and on a scale of 1 without figures", () => {
    expect(
      totalScaleOf(
        new Map([
          ["totalHeadhaul:max", 900],
          ["totalBackhaul:max", 1200],
        ]),
      ),
    ).toBe(1200);
    expect(totalScaleOf(new Map())).toBe(1);
  });
});
