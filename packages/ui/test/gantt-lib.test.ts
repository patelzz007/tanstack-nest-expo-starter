import {
  buildDependencyPath,
  buildEventIndex,
  findResource,
  flattenResources,
  getBaselineVariance,
  getDayKey,
  getDayTotalMinutes,
  getGanttDateRange,
  packTimedSegments,
  reorderResources,
  resolveOffDay,
  snapMinutes,
  stepGanttDate,
} from "@repo/ui/components/gantt/gantt-lib";
import {
  expandRecurrence,
  formatRRuleString,
  GanttRecurrenceError,
  parseRRuleString,
} from "@repo/ui/components/gantt/gantt-recurrence";
import type { GanttEvent, GanttResource, GanttSegment } from "@repo/ui/components/gantt/gantt-types";

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-18T12:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (iso: string) => new Date(`${iso}Z`);
const zone = { timeZone: "UTC" };
const march = { start: at("2026-03-01T00:00:00"), end: at("2026-04-01T00:00:00") };
const event = (overrides: Partial<GanttEvent> = {}): GanttEvent => ({
  id: "e",
  title: "Sync",
  start: at("2026-03-02T09:00:00"),
  end: at("2026-03-02T10:00:00"),
  ...overrides,
});
const resources: GanttResource[] = [
  { id: "p", title: "Planning", children: [{ id: "brief", title: "Brief" }] },
  { id: "d", title: "Design" },
];

describe("gantt date helpers", () => {
  it("computes exact and week-aligned ranges", () => {
    const month = getGanttDateRange("month", at("2026-03-18T12:00:00"), {
      ...zone,
      weekStartsOn: 1,
    });
    const quarter = getGanttDateRange("quarter", at("2026-03-18T12:00:00"), {
      ...zone,
      weekStartsOn: 1,
    });

    expect(month.visibleRange.start.getTime()).toBe(march.start.getTime());
    expect(month.visibleRange.end.getTime()).toBe(march.end.getTime());
    expect(quarter.activeRange.start.getTime()).toBe(at("2026-01-01T00:00:00").getTime());
    expect(quarter.visibleRange.start.getTime()).toBe(at("2025-12-29T00:00:00").getTime());
    expect(quarter.visibleRange.end.getTime()).toBe(at("2026-04-06T00:00:00").getTime());
  });

  it("steps by scale and respects daylight saving day lengths", () => {
    expect(stepGanttDate("quarter", at("2026-03-18T12:00:00"), 1, zone).getTime()).toBe(at("2026-06-18T12:00:00").getTime());
    expect(getDayKey(at("2026-03-18T23:00:00"), "Asia/Tokyo")).toBe("2026-03-19");
    expect(getDayTotalMinutes(at("2026-03-08T05:00:00"), "America/New_York")).toBe(23 * 60);
    expect(snapMinutes(52, 15)).toBe(45);
  });

  it("ends a day and a week at the start of a day where the clocks change at midnight", () => {
    // Santiago skips from 6 September 00:00 to 01:00, so that day starts at 1:00
    const santiago = { timeZone: "America/Santiago" };
    const noon = at("2026-09-06T12:00:00");

    expect(getGanttDateRange("day", noon, { ...santiago, weekStartsOn: 0 }).visibleRange.end.getTime()).toBe(
      at("2026-09-07T03:00:00").getTime(),
    );
    expect(getGanttDateRange("week", noon, { ...santiago, weekStartsOn: 0 }).visibleRange.end.getTime()).toBe(
      at("2026-09-13T03:00:00").getTime(),
    );
  });

  it("marks weekends and listed dates as off days", () => {
    expect(resolveOffDay(at("2026-03-07T12:00:00"), "UTC", true)).toBe(true);
    expect(resolveOffDay(at("2026-03-09T12:00:00"), "UTC", true)).toBe(false);
    expect(resolveOffDay(at("2026-03-09T12:00:00"), "UTC", { dates: [at("2026-03-09T00:00:00")] })).toBe(true);
    expect(resolveOffDay(at("2026-03-07T12:00:00"), "UTC", undefined)).toBe(false);
  });
});

describe("gantt resources and bars", () => {
  it("flattens and finds tree rows", () => {
    expect(flattenResources(resources).map((row) => [row.resource.id, row.depth])).toEqual([
      ["p", 0],
      ["brief", 1],
      ["d", 0],
    ]);
    expect(findResource(resources, "brief")?.title).toBe("Brief");
    expect(findResource(resources, "nope")).toBeNull();
  });

  it("reorders without mutating and rejects cycles and unknown targets", () => {
    const moved = reorderResources(resources, "brief", "d", 0);

    expect(moved).toEqual([
      { id: "p", title: "Planning", children: [] },
      { id: "d", title: "Design", children: [{ id: "brief", title: "Brief" }] },
    ]);
    expect(resources.at(0)?.children).toHaveLength(1);
    expect(reorderResources(resources, "p", "brief", 0)).toBeNull();
    expect(reorderResources(resources, "brief", "nope", 0)).toBeNull();
    expect(reorderResources(resources, "nope", null, 0)).toBeNull();
  });

  it("compares a bar to its baseline", () => {
    const baseline = {
      baselineStart: at("2026-03-02T00:00:00"),
      baselineEnd: at("2026-03-02T10:00:00"),
    };

    expect(getBaselineVariance(event(baseline))).toBe("on-time");
    expect(getBaselineVariance(event({ ...baseline, end: at("2026-03-03T00:00:00") }))).toBe("late");
    expect(getBaselineVariance(event())).toBeNull();
  });

  it("draws a dependency with an arrow at the target", () => {
    const { line, arrow } = buildDependencyPath(
      { x: 0, y: 10 },
      { x: 100, y: 50 },
      {
        clearance: 10,
        laneStep: 12,
        arrowSize: 8,
      },
    );

    expect(line).toBe("M 0 10 H 10 V 50 H 92");
    expect(arrow.startsWith("M 100 50")).toBe(true);
  });

  it("packs overlapping schedules into separate lanes, or one in single mode", () => {
    const { occurrences } = buildEventIndex([event({ id: "a" }), event({ id: "b" })], march, zone);
    const segments = (): GanttSegment[] =>
      occurrences.map((occurrence) => ({
        occurrence,
        day: march.start,
        isStart: true,
        isEnd: true,
        continuesBefore: false,
        continuesAfter: false,
        startMin: 0,
        endMin: 60,
      }));
    const stacked = segments();
    const single = segments();
    packTimedSegments(stacked);
    packTimedSegments(single, { mode: "single" });

    expect(stacked.map((segment) => segment.column)).toEqual([0, 1]);
    expect(single.map((segment) => segment.column)).toEqual([0, 0]);
  });
});

describe("gantt recurrence", () => {
  const starts = (rule: string, overrides: Partial<GanttEvent> = {}) =>
    expandRecurrence(event({ recurrence: rule, ...overrides }), march, zone).map((item) => item.start.toISOString().slice(0, 10));

  it("round-trips an RRULE string", () => {
    const rule = "FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=MO,WE";

    expect(formatRRuleString(parseRRuleString(`RRULE:${rule}`))).toBe(rule);
  });

  it("expands weekly days with a count", () => {
    expect(starts("FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4")).toEqual(["2026-03-02", "2026-03-04", "2026-03-09", "2026-03-11"]);
  });

  it("keeps a long-running daily series visible in a later window", () => {
    const result = starts("FREQ=DAILY", {
      start: at("2015-01-01T09:00:00"),
      end: at("2015-01-01T10:00:00"),
    });

    expect(result).toHaveLength(31);
    expect(result.at(0)).toBe("2026-03-01");
  });

  it("honours UNTIL, exclusions and extra dates", () => {
    const occurrences = expandRecurrence(
      event({
        recurrence: {
          freq: "daily",
          until: at("2026-03-04T23:00:00"),
          exDates: [at("2026-03-03T09:00:00")],
          rDates: [at("2026-03-20T09:00:00")],
        },
      }),
      march,
      zone,
    );

    expect(occurrences.map((item) => item.start.getUTCDate())).toEqual([2, 4, 20]);
  });

  it("throws on rules it cannot honour", () => {
    expect(() => parseRRuleString("FREQ=HOURLY")).toThrow(GanttRecurrenceError);
    expect(() => parseRRuleString("INTERVAL=2")).toThrow("missing FREQ");
    expect(() => starts("FREQ=MONTHLY;BYMONTHDAY=1")).toThrow("BYMONTHDAY");
  });

  it("replaces an overridden instance and accepts a custom expander", () => {
    const series = event({ recurrence: "FREQ=DAILY;COUNT=2" });
    const override = event({
      id: "o",
      recurringEventId: "e",
      originalStart: at("2026-03-03T09:00:00"),
      start: at("2026-03-05T09:00:00"),
      end: at("2026-03-05T10:00:00"),
    });
    const replaced = buildEventIndex([series, override], march, zone);
    const custom = buildEventIndex([series], march, {
      ...zone,
      getOccurrences: () => [{ start: at("2026-03-10T00:00:00"), end: at("2026-03-11T00:00:00") }],
    });

    expect(replaced.occurrences.map((item) => item.eventId)).toEqual(["e", "o"]);
    expect(custom.occurrences).toHaveLength(1);
  });
});
