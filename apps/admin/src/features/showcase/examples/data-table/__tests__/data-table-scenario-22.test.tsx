// @vitest-environment jsdom
import { JOB_SCHEDULE_DAYS, JobScheduleRowSchema } from "@repo/contracts/showcase";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  CREW_CAPACITY_HOURS,
  DAILY_LOAD_ID,
  DataTableScenario22Example,
  dayChips,
  dayHeader,
  dayOf,
  JOB_SCHEDULE_DATASET,
  scheduleLines,
  type ScheduleLine,
} from "@/features/showcase/examples/data-table/data-table-scenario-22";

import { bodyCell, kpiLabels, pageViolations, rowIds, tableNamed, useScenarioHarness } from "./data-table-scenario-16-30-harness";
import { expectOpeningQuery, renderOver, settle, storedApi, storedRows } from "./data-table-scenario-api";

useScenarioHarness();

/** The eight crews the API stores. */
const JOB_CREWS = storedRows(JOB_SCHEDULE_DATASET, JobScheduleRowSchema);

beforeEach(() => {
  // jsdom lays nothing out: a 400 by 800 viewport, so the row and column windows have something to mount.
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800);
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** The board's scroll viewport. */
function viewport(): HTMLElement {
  const found = document.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
  if (found === null) throw new Error("No viewport");
  return found;
}

/** A crew line of no days. */
const BASE: ScheduleLine = {
  kind: "crew",
  id: "c",
  crew: "Crew X",
  lead: "Lee Mei",
  trade: "Tiling",
  days: {},
  totalHours: 0,
  doubleBookings: 0,
  lostDays: 0,
};

/** A crew line with one day set, the rest free. */
function crewWith(day: Partial<ScheduleLine["days"][string]>): ScheduleLine {
  return {
    ...BASE,
    days: { d: { jobs: [], hours: 0, delivery: false, inspection: false, doubleBooked: false, ...day } },
  };
}

describe("scenario 22, Job Schedule", () => {
  it("draws the eight stored crews and the daily load under them, pinned, under three key figures", async () => {
    const api = storedApi(JOB_SCHEDULE_DATASET);
    await renderOver(api, <DataTableScenario22Example />);
    expectOpeningQuery(api, JOB_SCHEDULE_DATASET, [], 1000);
    const table = tableNamed("Job schedule");
    expect(rowIds(table)).toEqual([...JOB_CREWS.map((crew) => crew.id), DAILY_LOAD_ID]);
    const [first] = JOB_CREWS;
    expect(bodyCell(table, first?.id ?? "", "crew").getAttribute("data-pinned")).toBe("start");
    expect(bodyCell(table, first?.id ?? "", "totalHours").getAttribute("data-pinned")).toBe("end");
    expect(bodyCell(table, DAILY_LOAD_ID, "lead").textContent).toBe("All crews");
    expect(screen.getByRole("columnheader", { name: "Week 1" })).toBeDefined();
    expect(kpiLabels("Job schedule key figures")).toEqual(["hours", "doubleBookings", "peakLoad"]);
    expect(await pageViolations()).toEqual([]);
  });

  it("windows the day columns: the last week mounts once the board is scrolled to it", async () => {
    await renderOver(storedApi(JOB_SCHEDULE_DATASET), <DataTableScenario22Example />);
    const last = JOB_SCHEDULE_DAYS.at(-1) ?? "";
    expect(screen.queryByRole("columnheader", { name: dayHeader(last) })).toBeNull();
    act(() => {
      viewport().scrollLeft = 4000;
      fireEvent.scroll(viewport());
    });
    await settle((): void => {
      expect(screen.getByRole("columnheader", { name: dayHeader(last) })).toBeDefined();
    });
  });

  it("sums every crew's hours into the daily load, against the crews' capacity", () => {
    const load = scheduleLines(JOB_CREWS).at(-1);
    const [day] = JOB_SCHEDULE_DAYS;
    const hours = JOB_CREWS.reduce((sum, crew) => sum + dayOf(crew, day ?? "").hours, 0);
    expect(load?.kind).toBe("load");
    expect(load === undefined ? [] : dayChips(load, day ?? "")).toEqual([
      {
        label: `${String(hours)} of ${String(CREW_CAPACITY_HOURS)} h`,
        variant: hours >= CREW_CAPACITY_HOURS * 0.9 ? "warning-light" : "outline",
      },
    ]);
    const busy: ScheduleLine = { ...BASE, kind: "load", days: { d: { ...dayOf(crewWith({}), "d"), hours: 60 } } };
    expect(dayChips(busy, "d")).toEqual([{ label: `60 of ${String(CREW_CAPACITY_HOURS)} h`, variant: "warning-light" }]);
    const quiet: ScheduleLine = { ...busy, days: { d: { ...dayOf(crewWith({}), "d"), hours: 4 } } };
    expect(dayChips(quiet, "d")).toEqual([{ label: `4 of ${String(CREW_CAPACITY_HOURS)} h`, variant: "outline" }]);
  });

  it("marks a crew's day: a double booking first, then the jobs' hours, then the delivery and inspection", () => {
    const day = crewWith({
      jobs: [
        { site: "Nilai Depot", hours: 6 },
        { site: "Cheras Clinic", hours: 4 },
      ],
      hours: 10,
      delivery: true,
      inspection: true,
      doubleBooked: true,
    });
    expect(dayChips(day, "d").map((chip) => chip.label)).toEqual([
      "Double booked",
      "6 h Nilai Depot",
      "4 h Cheras Clinic",
      "Delivery",
      "Inspection",
    ]);
    expect(dayChips(crewWith({}), "d")).toEqual([]);
    expect(dayChips(crewWith({}), "a day off the board")).toEqual([]);
  });
});
