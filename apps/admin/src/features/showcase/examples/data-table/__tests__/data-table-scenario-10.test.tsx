// @vitest-environment jsdom
// Scenario 10, Technician Capacity, used: the month opens busiest first with the band of key figures and each day's
// load in its header (summed by the API), the API sorts by a column and by a day, a day off shows its chip, and axe finds
// nothing serious.
import {
  TECHNICIAN_CAPACITY_DAYS,
  type TechnicianCapacityRow,
  TechnicianCapacityRowSchema,
  TechnicianDayStateSchema,
  technicianHoursField,
  TechnicianSkillSchema,
} from "@repo/contracts/showcase";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  TECHNICIAN_DATASET,
  dailyLoad,
  DataTableScenario10Example,
  dayOffChips,
  dayStateLabel,
  dayTone,
  hoursOf,
  hoursOn,
  skillVariant,
  stateOn,
  TechnicianDay,
  utilisationTone,
} from "@/features/showcase/examples/data-table/data-table-scenario-10";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";

const TECHNICIANS = storedRows(TECHNICIAN_DATASET, TechnicianCapacityRowSchema);
const FIRST_DAY = TECHNICIAN_CAPACITY_DAYS.at(0) ?? "";

/** The first technician of the list. */
function firstTechnician(): TechnicianCapacityRow {
  const first = TECHNICIANS.at(0);
  if (first === undefined) throw new Error("no technicians");
  return first;
}

/** The figure a KPI card of the band shows. */
function figure(id: string): string {
  const card = document.querySelector(`[data-kpi-id="${id}"]`);
  if (card === null) throw new Error(`no KPI ${id}`);
  return card.textContent;
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error");
  // jsdom lays nothing out: give the matrix's viewport a size, so its windows mount every row and the first days.
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(1200);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1600);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(41);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe("DataTableScenario10Example", () => {
  installJsdomUiShims();

  it("draws the month busiest first, with the key figures, the day's load and no serious accessibility issue", async () => {
    await renderOver(storedApi(TECHNICIAN_DATASET), <DataTableScenario10Example />);
    expect(screen.getByRole("grid", { name: "Technician capacity, December 2026" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Key figures of the month" })).toBeTruthy();
    const booked = TECHNICIANS.reduce((sum, technician) => sum + technician.bookedHours, 0);
    expect(figure("booked")).toContain(booked.toLocaleString("en-MY"));
    const utilisation = screen.getByRole("columnheader", { name: /Utilisation/u });
    expect(utilisation.getAttribute("aria-sort")).toBe("descending");
    const busiest = TECHNICIANS.toSorted((left, right) => right.utilisation - left.utilisation).at(0);
    const [, firstBodyRow] = screen.getAllByRole("row");
    expect(firstBodyRow?.textContent).toContain(busiest?.name ?? "");
    const firstDay = screen.getByRole("columnheader", { name: /^Tue 1, load/u });
    const load = TECHNICIANS.reduce((sum, technician) => sum + hoursOn(technician, FIRST_DAY), 0);
    await waitFor((): void => {
      expect(firstDay.textContent).toContain(`${load.toLocaleString("en-MY")} h`);
    });
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("sorts by a day and by name on the API", async () => {
    const user = userEvent.setup();
    const api = storedApi(TECHNICIAN_DATASET);
    await renderOver(api, <DataTableScenario10Example />);
    const day = screen.getByRole("columnheader", { name: /^Tue 1, load/u });
    await user.click(within(day).getByRole("button", { name: /^Tue 1, load/u }));
    await waitFor((): void => {
      expect(api.asked.at(-1)?.query.sorting).toEqual([
        { field: technicianHoursField(FIRST_DAY), direction: "desc", nulls: "last" },
      ]);
    });
    const name = screen.getByRole("columnheader", { name: /^Technician/u });
    await user.click(within(name).getByRole("button", { name: /^Technician/u }));
    await waitFor((): void => {
      expect(api.asked.at(-1)?.query.sorting).toEqual([{ field: "name", direction: "asc", nulls: "last" }]);
    });
    const first = TECHNICIANS.map((technician) => technician.name).toSorted((left, right) => left.localeCompare(right, "en"));
    await waitFor((): void => {
      const [, firstBodyRow] = screen.getAllByRole("row");
      expect(firstBodyRow?.textContent).toContain(first.at(0) ?? "");
    });
  });

  it("shows a working day's hours with its state, and a day off as a chip", () => {
    const technician = firstTechnician();
    const workday = TECHNICIAN_CAPACITY_DAYS.find((day) => stateOn(technician, day) === "booked") ?? "";
    const { unmount } = render(<TechnicianDay technician={technician} day={workday} />, { wrapper: UiKitTestProviders });
    expect(screen.getByText("Booked")).toBeTruthy();
    expect(screen.getByText(String(hoursOn(technician, workday)))).toBeTruthy();
    unmount();
    render(<TechnicianDay technician={technician} day="2026-12-25" />, { wrapper: UiKitTestProviders });
    expect(screen.getByText("Holiday")).toBeTruthy();
  });
});

describe("the capacity days", () => {
  it("read a day's load from the API's figures, 0 when it gave none", () => {
    expect(dailyLoad(new Map([[`${technicianHoursField(FIRST_DAY)}:sum`, 42]]), FIRST_DAY)).toBe(42);
    expect(dailyLoad(new Map(), FIRST_DAY)).toBe(0);
  });

  it("read a day outside the month as off, with no hours", () => {
    const technician = firstTechnician();
    expect(stateOn(technician, "2027-01-01")).toBe("off");
    expect(hoursOn(technician, "2027-01-01")).toBe(0);
    expect(hoursOf(FIRST_DAY)(technician)).toBe(hoursOn(technician, FIRST_DAY));
    expect(stateOn(technician, "2026-12-25")).toBe("holiday");
  });

  it("tint and name every state", () => {
    expect(dayTone("overtime")).toBe("warning");
    expect(dayTone("available")).toBe("success");
    expect(dayTone("booked")).toBe("info");
    expect(utilisationTone({ ...firstTechnician(), utilisation: 104 })).toBe("warning");
    expect(utilisationTone({ ...firstTechnician(), utilisation: 80 })).toBe("info");
    expect(["booked", "available", "overtime", "off", "holiday"].map((state) => dayStateLabel(stateOf(state)))).toEqual([
      "Booked",
      "Available",
      "Overtime",
      "Off",
      "Holiday",
    ]);
    expect(dayOffChips("holiday")).toEqual([{ label: "Holiday", variant: "violet" }]);
    expect(dayOffChips("off")).toEqual([{ label: "Off", variant: "secondary" }]);
  });

  it("give every skill its badge", () => {
    expect(["HVAC", "Electrical", "Plumbing", "Lifts", "Fire safety"].map((skill) => skillVariant(skillOf(skill)))).toEqual([
      "blue",
      "yellow",
      "teal",
      "violet",
      "red",
    ]);
  });
});

/** A state's words read back through the dataset's schema. */
function stateOf(state: string): TechnicianCapacityRow["dayStates"][string] {
  return TechnicianDayStateSchema.parse(state);
}

/** A skill's words read back through the dataset's schema. */
function skillOf(skill: string): TechnicianCapacityRow["skill"] {
  return TechnicianSkillSchema.parse(skill);
}
