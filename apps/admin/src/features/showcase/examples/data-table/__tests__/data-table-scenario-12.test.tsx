// @vitest-environment jsdom
// Scenario 12, Freight & Cargo Services, used: the lane matrix with a split bar per lane on one shared scale, the key
// figures of the whole matrix, the busiest origin first, a sort by the origin's name, and the side sheet
// that lists a port's lanes; axe finds nothing serious.
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  DataTableScenario12Example,
  LANE_SCALE_TEU,
  laneOf,
  laneTeu,
} from "@/features/showcase/examples/data-table/data-table-scenario-12";
import { freightCargoServicesDataset, FREIGHT_PORTS, type FreightRow } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const ORIGINS: readonly FreightRow[] = freightCargoServicesDataset.rows().toArray();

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
    render(<DataTableScenario12Example />, { wrapper: UiKitTestProviders });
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
    render(<DataTableScenario12Example />, { wrapper: UiKitTestProviders });
    const busiest = ORIGINS.toSorted((a, b): number => b.totalHeadhaul - a.totalHeadhaul).map((row): string => row.origin);
    expect(shownOrigins()).toEqual(busiest);

    await user.click(screen.getByRole("button", { name: /^Origin/ }));
    expect(shownOrigins()).toEqual(ORIGINS.map((row): string => row.origin).toSorted((a, b): number => a.localeCompare(b)));
  });

  it("opens an origin's lanes with their rates and transit times in the side sheet", async () => {
    const user = userEvent.setup();
    render(<DataTableScenario12Example />, { wrapper: UiKitTestProviders });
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
    expect(LANE_SCALE_TEU).toBeGreaterThanOrEqual(busiest);
    expect(LANE_SCALE_TEU % 500).toBe(0);
  });
});
