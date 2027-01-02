// @vitest-environment jsdom
import { JOB_SCHEDULE_DAYS, JobScheduleRowSchema } from "@repo/contracts/showcase";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  CREW_CAPACITY_HOURS,
  dailyLoad,
  DataTableScenario22Example,
  dayChips,
  dayHeader,
  dayHoursField,
  dayOf,
  JOB_SCHEDULE_DATASET,
  loadChip,
  lostDaysChip,
  lostDaysTotal,
  type ScheduleLine,
  scheduleKpis,
} from "@/features/showcase/examples/data-table/data-table-scenario-22";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { bodyCell, kpiLabels, pageViolations, rowIds, tableNamed, useScenarioHarness } from "./data-table-scenario-16-30-harness";
import { expectOpeningQuery, renderOver, settle, storedApi, storedDataset, storedRows } from "./data-table-scenario-api";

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
  it("draws the eight stored crews, pinned, each day's header with its load, under three key figures", async () => {
    const api = storedApi(JOB_SCHEDULE_DATASET);
    await renderOver(api, <DataTableScenario22Example />);
    expectOpeningQuery(api, JOB_SCHEDULE_DATASET, [], 10);
    const table = tableNamed("Job schedule");
    expect(rowIds(table)).toEqual(JOB_CREWS.map((crew) => crew.id));
    const [first] = JOB_CREWS;
    expect(bodyCell(table, first?.id ?? "", "crew").getAttribute("data-pinned")).toBe("start");
    expect(bodyCell(table, first?.id ?? "", "totalHours").getAttribute("data-pinned")).toBe("end");
    const [day = ""] = JOB_SCHEDULE_DAYS;
    const hours = JOB_CREWS.reduce((sum, crew) => sum + dayOf(crew, day).hours, 0);
    const headers = screen.getAllByRole("columnheader").map((header) => header.textContent);
    expect(headers).toContain(`${dayHeader(day)}, load ${loadChip(hours).label}`);
    const peak = Math.max(...JOB_SCHEDULE_DAYS.map((each) => JOB_CREWS.reduce((sum, crew) => sum + dayOf(crew, each).hours, 0)));
    expect(document.querySelector('[data-kpi-id="peakLoad"]')?.textContent).toContain(String(peak));
    expect(screen.getByRole("columnheader", { name: "Week 1" })).toBeDefined();
    expect(kpiLabels("Job schedule key figures")).toEqual(["hours", "doubleBookings", "peakLoad"]);
    expect(await pageViolations()).toEqual([]);
  });

  it("windows the day columns: the last week mounts once the board is scrolled to it", async () => {
    await renderOver(storedApi(JOB_SCHEDULE_DATASET), <DataTableScenario22Example />);
    const last = JOB_SCHEDULE_DAYS.at(-1) ?? "";
    const header = new RegExp(`^${dayHeader(last)}`, "u");
    expect(screen.queryByRole("columnheader", { name: header })).toBeNull();
    act(() => {
      viewport().scrollLeft = 4000;
      fireEvent.scroll(viewport());
    });
    await settle((): void => {
      expect(screen.getByRole("columnheader", { name: header })).toBeDefined();
    });
    // Past the last week, the Lost days header carries every crew's lost days, summed by the API.
    const lost = JOB_CREWS.reduce((sum, crew) => sum + crew.lostDays, 0);
    await settle((): void => {
      const headers = screen.getAllByRole("columnheader").map((each) => each.textContent);
      expect(headers).toContain(`Lost days, all crews ${String(lost)} in all`);
    });
  });

  it("reads the lost days' total from the API's sum, and none before it", () => {
    expect(lostDaysTotal(new Map([["lostDays:sum", 7]]))).toBe(7);
    expect(lostDaysTotal(new Map())).toBeNull();
    expect([lostDaysChip(7), lostDaysChip(0), lostDaysChip(null)]).toEqual([
      { label: "7 in all", variant: "warning-light" },
      { label: "0 in all", variant: "outline" },
      { label: "– in all", variant: "outline" },
    ]);
  });

  it("reads each day's load from the API's sums, against the crews' capacity, and the busiest day from them", () => {
    const loads = new Map([[`${dayHoursField("2026-12-01")}:sum`, 60]]);
    expect(dailyLoad(loads, "2026-12-01")).toBe(60);
    expect(dailyLoad(loads, "2026-12-02")).toBe(0);
    expect(loadChip(60)).toEqual({ label: `60 of ${String(CREW_CAPACITY_HOURS)} h`, variant: "warning-light" });
    expect(loadChip(4)).toEqual({ label: `4 of ${String(CREW_CAPACITY_HOURS)} h`, variant: "outline" });
    const kpis = showcaseKpisOf(storedDataset(JOB_SCHEDULE_DATASET).meta.kpis);
    const figures = new Map([["totalHours:sum", 900]]);
    const read = new Map(scheduleKpis(kpis, figures, loads).map((kpi) => [kpi.id, kpi.value.current]));
    expect(read.get("hours")).toBe(900);
    expect(read.get("peakLoad")).toBe(60);
    expect(new Map(scheduleKpis(kpis, figures, new Map()).map((kpi) => [kpi.id, kpi.value.current])).get("peakLoad")).toBe(0);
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
