import {
  asHtmlElement,
  queryHtmlElements,
  buildEventIndex,
  defaultEventOrder,
  eventsOverlap,
  flattenResources,
  getDayKey,
  getViewDateRange,
  isBarOccurrence,
  packTimedSegments,
  rangesIntersect,
  resolveOffDay,
  segmentColumns,
  segmentMinutes,
  segmentOccurrence,
  spansMultipleDays,
  stepDate,
  type BuildIndexOptions,
  type ViewRangeOptions,
  dateAtClockMinutes,
  getClockMinutes,
  getClockSlot,
} from "@repo/ui/components/event-calendar/event-calendar-lib";
import {
  EventCalendarRecurrenceError,
  expandRecurrence,
  formatRRuleString,
  parseRRuleString,
} from "@repo/ui/components/event-calendar/event-calendar-recurrence";
import type {
  CalendarEvent,
  CalendarView,
  EventCalendarOccurrence,
  EventCalendarSegment,
} from "@repo/ui/components/event-calendar/event-calendar-types";
import type { DataObject } from "@repo/ui/lib/types";

const at = (iso: string) => new Date(`${iso}Z`);
const zone = { timeZone: "UTC" };
const range = { start: at("2026-03-01T00:00:00"), end: at("2026-04-12T00:00:00") };
const view: ViewRangeOptions = {
  timeZone: "UTC",
  weekStartsOn: 0,
  dayCount: 3,
  agendaDayCount: 14,
  fixedWeeks: false,
};
const event = (overrides: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: "e",
  title: "Sync",
  start: at("2026-03-02T09:00:00"),
  end: at("2026-03-02T10:00:00"),
  ...overrides,
});
const days = (rule: string, start = "2026-03-02") =>
  expandRecurrence(event({ recurrence: rule, start: at(`${start}T09:00:00`), end: at(`${start}T10:00:00`) }), range, zone).map(
    (item) => item.start.toISOString().slice(0, 10),
  );

describe("event calendar date helpers", () => {
  it("computes the visible range of each view", () => {
    const date = at("2026-03-18T12:00:00");
    const iso = (value: Date) => new Date(value.getTime()).toISOString().slice(0, 10);
    const bounds = (name: "month" | "week" | "day" | "days" | "agenda") => {
      const { visibleRange } = getViewDateRange(name, date, view);
      return [iso(visibleRange.start), iso(visibleRange.end)];
    };

    expect(bounds("month")).toEqual(["2026-03-01", "2026-04-05"]);
    expect(bounds("week")).toEqual(["2026-03-15", "2026-03-22"]);
    expect(bounds("day")).toEqual(["2026-03-18", "2026-03-19"]);
    expect(bounds("days")).toEqual(["2026-03-18", "2026-03-21"]);
    expect(bounds("agenda")).toEqual(["2026-03-18", "2026-04-01"]);
  });

  it("keeps a month end a month end when stepping", () => {
    const opts = { ...zone, dayCount: 3, agendaDayCount: 7 };
    const february = stepDate("month", at("2026-01-31T12:00:00"), 1, opts);

    expect(getDayKey(february, "UTC")).toBe("2026-02-28");
    expect(getDayKey(stepDate("month", february, -1, opts), "UTC")).toBe("2026-01-31");
    expect(getDayKey(stepDate("days", february, 1, opts), "UTC")).toBe("2026-03-03");
  });

  it("tells bar events from timed ones and marks off days", () => {
    const oneDay = { start: at("2026-03-02T00:00:00"), end: at("2026-03-03T00:00:00") };

    expect(
      isBarOccurrence({
        key: "k",
        eventId: "e",
        event: event(),
        allDay: false,
        isRecurring: false,
        ...oneDay,
      }),
    ).toBe(false);
    expect(resolveOffDay(at("2026-03-06T12:00:00"), "UTC", true, [5])).toBe(true);
    expect(resolveOffDay(at("2026-03-06T12:00:00"), "UTC", false)).toBe(false);
  });

  it("buckets events by day, packs overlaps and lays out multi-day bars", () => {
    const index = buildEventIndex(
      [
        event({ id: "a" }),
        event({ id: "b", start: at("2026-03-02T09:30:00"), end: at("2026-03-02T11:00:00") }),
        event({
          id: "trip",
          start: at("2026-03-06T00:00:00"),
          end: at("2026-03-10T00:00:00"),
          allDay: true,
        }),
      ],
      range,
      { ...zone, weekStartsOn: 0 },
    );

    expect(index.byDay.get("2026-03-02")?.timed.map((segment) => [segment.column, segment.columnCount])).toEqual([
      [0, 2],
      [1, 2],
    ]);
    expect(index.byDay.get("2026-03-07")?.allDay).toHaveLength(1);
    expect(index.weekRows.map((row) => row.bars.at(0))).toEqual([
      expect.objectContaining({ colStart: 5, colSpan: 2, continuesAfter: true }),
      expect.objectContaining({ colStart: 0, colSpan: 2, continuesBefore: true }),
    ]);
  });
});

const occurrence = (start: string, end: string, key = "k"): EventCalendarOccurrence => ({
  key,
  eventId: key,
  event: event({ id: key }),
  start: at(start),
  end: at(end),
  allDay: false,
  isRecurring: false,
});

describe("event calendar clock time on the days the clocks change", () => {
  const timeZone = "America/New_York";
  // New York skips 2:00 on March 8th and repeats 1:00 on November 1st
  const spring = new Date("2026-03-08T05:00:00Z");
  const fall = new Date("2026-11-01T04:00:00Z");

  it("reads what the clock shows, not the minutes gone since midnight", () => {
    expect(getClockMinutes(new Date("2026-03-08T07:00:00Z"), spring, timeZone)).toBe(180);
    expect(getClockMinutes(new Date("2026-03-09T04:00:00Z"), spring, timeZone)).toBe(1440);
  });

  it("finds a repeated time on the side asked for, and a skipped one past the gap", () => {
    const later = new Date("2026-11-01T06:10:00Z");

    expect(dateAtClockMinutes(fall, 90, timeZone).getTime()).toBe(Date.parse("2026-11-01T05:30:00Z"));
    expect(dateAtClockMinutes(fall, 90, timeZone, later).getTime()).toBe(Date.parse("2026-11-01T06:30:00Z"));
    expect(dateAtClockMinutes(spring, 150, timeZone).getTime()).toBe(Date.parse("2026-03-08T07:30:00Z"));
  });

  it("keeps the length of a slot inside the skipped hour", () => {
    const { start, end } = getClockSlot(spring, 135, 165, timeZone);

    expect(end.getTime() - start.getTime()).toBe(30 * 60000);
  });
});

describe("event calendar view arithmetic", () => {
  const steps = { ...zone, dayCount: 0, agendaDayCount: 0 };
  const from = at("2026-03-18T12:00:00");

  it.each<[CalendarView, string]>([
    ["week", "2026-03-25"],
    ["day", "2026-03-19"],
    ["resource", "2026-03-19"],
    // A day count below one still moves.
    ["days", "2026-03-19"],
    ["agenda", "2026-03-19"],
  ])("steps the %s view by one period", (name, expected) => {
    expect(getDayKey(stepDate(name, from, 1, steps), "UTC")).toBe(expected);
  });

  it("covers six rows with fixed weeks, one day for resources and at least one day", () => {
    const last = (value: Date) => getDayKey(value, "UTC");
    const empty = { ...view, dayCount: 0, agendaDayCount: 0 };

    expect(last(getViewDateRange("month", from, { ...view, fixedWeeks: true }).visibleRange.end)).toBe("2026-04-12");
    expect(last(getViewDateRange("resource", from, view).visibleRange.end)).toBe("2026-03-19");
    expect(last(getViewDateRange("days", from, empty).visibleRange.end)).toBe("2026-03-19");
    expect(last(getViewDateRange("agenda", from, empty).visibleRange.end)).toBe("2026-03-19");
  });

  it("treats ranges as half-open", () => {
    const morning = occurrence("2026-03-02T09:00:00", "2026-03-02T10:00:00");
    const next = occurrence("2026-03-02T10:00:00", "2026-03-02T11:00:00");
    const across = occurrence("2026-03-02T09:30:00", "2026-03-02T10:30:00");

    for (const overlaps of [eventsOverlap, rangesIntersect]) {
      expect(overlaps(morning, across)).toBe(true);
      expect(overlaps(morning, next)).toBe(false);
      expect(overlaps(next, morning)).toBe(false);
    }
  });

  it("judges a multi-day span in the display zone, or in the date frame without one", () => {
    const overnight = { start: at("2026-03-02T00:00:00"), end: at("2026-03-03T00:00:00") };
    const longer = { start: at("2026-03-02T00:00:00"), end: at("2026-03-04T00:00:00") };

    expect(spansMultipleDays(overnight, "UTC")).toBe(false);
    expect(spansMultipleDays(longer)).toBe(true);
  });
});

describe("event calendar segmentation", () => {
  const window = { start: at("2026-03-02T00:00:00"), end: at("2026-03-04T00:00:00") };
  const parts = (start: string, end: string) =>
    segmentOccurrence(occurrence(start, end), window, "UTC").map((segment) => [
      segment.day.getUTCDate(),
      segment.startMin,
      segment.endMin,
      segment.isStart,
      segment.isEnd,
    ]);

  it("clamps to the range and flags what continues", () => {
    expect(parts("2026-03-01T12:00:00", "2026-03-05T12:00:00")).toEqual([
      [2, 0, 1440, false, false],
      [3, 0, 1440, false, false],
    ]);
  });

  it("emits nothing outside the range, or for a day an event only touches at midnight", () => {
    expect(parts("2026-02-01T00:00:00", "2026-02-02T00:00:00")).toEqual([]);
    expect(parts("2026-03-01T00:00:00", "2026-03-02T00:00:00")).toEqual([]);
    expect(parts("2026-03-02T23:00:00", "2026-03-03T00:00:00")).toEqual([[2, 1380, 1440, true, true]]);
  });

  it("gives a zero-length event one segment, also at midnight", () => {
    expect(parts("2026-03-03T09:00:00", "2026-03-03T09:00:00")).toEqual([[3, 540, 540, true, true]]);
    expect(parts("2026-03-03T00:00:00", "2026-03-03T00:00:00")).toEqual([[3, 0, 0, true, true]]);
  });
});

describe("event calendar column packing", () => {
  const segment = (key: string, startMin?: number, endMin?: number): EventCalendarSegment => ({
    occurrence: occurrence("2026-03-02T00:00:00", "2026-03-02T01:00:00", key),
    day: at("2026-03-02T00:00:00"),
    isStart: true,
    isEnd: true,
    continuesBefore: false,
    continuesAfter: false,
    startMin,
    endMin,
  });
  const layout = (segments: EventCalendarSegment[]) => segments.map((item) => [item.column, item.columnCount, item.columnSpan]);

  it("reuses a freed column and widens into empty ones", () => {
    const segments = [
      segment("long", 0, 240),
      segment("a", 0, 60),
      segment("b", 0, 60),
      segment("late", 60, 120),
      segment("wide", 120, 180),
    ];

    packTimedSegments(segments);

    expect(layout(segments)).toEqual([
      [0, 3, 1],
      [1, 3, 1],
      [2, 3, 1],
      [1, 3, 2],
      [1, 3, 2],
    ]);
  });

  it("reads an unpacked segment as full width, starting when the day does", () => {
    expect(segmentColumns(segment("bare"))).toEqual({ column: 0, columnCount: 1, columnSpan: 1 });
    expect(segmentMinutes(segment("bare"))).toEqual({ startMin: 0, endMin: 0 });
    expect(segmentMinutes(segment("open", 90))).toEqual({ startMin: 90, endMin: 90 });
  });

  it("gives segments without minutes the minimum slot at midnight", () => {
    const segments = [segment("b"), segment("a")];

    packTimedSegments(segments);
    packTimedSegments([]);

    expect(layout(segments)).toEqual([
      [1, 2, 1],
      [0, 2, 1],
    ]);
  });
});

describe("event calendar index", () => {
  const options: BuildIndexOptions<DataObject> = { ...zone, weekStartsOn: 0 };

  it("lets an edited occurrence replace the one it was made from", () => {
    const series = event({ id: "s", recurrence: "FREQ=DAILY;COUNT=3" });
    const edited = (id: string, start: string) =>
      event({
        id,
        recurringEventId: "s",
        originalStart: at(start),
        start: at("2026-03-20T09:00:00"),
        end: at("2026-03-20T10:00:00"),
      });
    const orphan = event({ id: "o", recurringEventId: "s" });

    const { occurrences } = buildEventIndex(
      [series, edited("one", "2026-03-03T09:00:00"), edited("two", "2026-03-04T09:00:00"), orphan],
      range,
      options,
    );

    expect(occurrences.filter((item) => item.eventId === "s").map((item) => item.start.getUTCDate())).toEqual([2]);
    expect(occurrences).toHaveLength(4);
  });

  it("takes occurrences from a custom expander, and expands the rest itself", () => {
    const slot = (day: string) => ({ start: at(`${day}T09:00:00`), end: at(`${day}T10:00:00`) });
    const { occurrences } = buildEventIndex(
      [
        event({ id: "custom" }),
        event({ id: "leave", allDay: true }),
        event({ id: "plain" }),
        event({ id: "x", recurringEventId: "custom", originalStart: at("2026-03-10T09:00:00") }),
      ],
      range,
      {
        ...options,
        getOccurrences: (item) =>
          item.id === "custom" || item.id === "leave" ? [slot("2026-03-09"), slot("2026-03-10"), slot("2027-01-01")] : null,
      },
    );

    const startDays = (id: string) =>
      occurrences.filter((item) => item.eventId === id).map((item) => [item.start.getUTCDate(), item.allDay]);
    expect(startDays("custom")).toEqual([[9, false]]);
    expect(startDays("leave")).toEqual([
      [9, true],
      [10, true],
    ]);
    expect(startDays("plain")).toEqual([[2, false]]);
  });

  it("orders by start, then longest first, then key", () => {
    const early = occurrence("2026-03-02T08:00:00", "2026-03-02T09:00:00", "z");
    const long = occurrence("2026-03-02T09:00:00", "2026-03-02T11:00:00", "b");
    const a = occurrence("2026-03-02T09:00:00", "2026-03-02T10:00:00", "a");
    const c = occurrence("2026-03-02T09:00:00", "2026-03-02T10:00:00", "c");

    expect([c, a, long, early].toSorted(defaultEventOrder).map((item) => item.key)).toEqual(["z", "b", "a", "c"]);
  });

  it("flattens resources depth first and marks off days", () => {
    const rows = flattenResources([
      { id: "floor", title: "Floor", children: [{ id: "room", title: "Room" }] },
      { id: "van", title: "Van", children: [] },
    ]);
    const tuesday = at("2026-03-03T12:00:00");

    expect(rows.map((row) => [row.resource.id, row.depth])).toEqual([
      ["floor", 0],
      ["room", 1],
      ["van", 0],
    ]);
    expect(resolveOffDay(at("2026-03-07T12:00:00"), "UTC", true)).toBe(true);
    expect(resolveOffDay(tuesday, "UTC", { weekendDays: [2] }, [5])).toBe(true);
    expect(resolveOffDay(tuesday, "UTC", { dates: [at("2026-03-03T00:00:00")] })).toBe(true);
    expect(resolveOffDay(tuesday, "UTC", { dates: [at("2026-03-04T00:00:00")] })).toBe(false);
    expect(resolveOffDay(tuesday, "UTC", { isOffDay: () => true })).toBe(true);
    expect(resolveOffDay(tuesday, "UTC", undefined)).toBe(false);
  });
});

describe("event calendar recurrence", () => {
  it("round-trips an RRULE string with ordinals", () => {
    const rule = "FREQ=MONTHLY;COUNT=3;BYDAY=-1FR";

    expect(formatRRuleString(parseRRuleString(rule))).toBe(rule);
  });

  it("expands weekly, last-weekday and month-day rules", () => {
    expect(days("FREQ=WEEKLY;BYDAY=MO,WE;COUNT=3")).toEqual(["2026-03-02", "2026-03-04", "2026-03-09"]);
    expect(days("FREQ=MONTHLY;BYDAY=-1FR")).toEqual(["2026-03-27"]);
    expect(days("FREQ=MONTHLY;BYMONTHDAY=-1", "2026-01-31")).toEqual(["2026-03-31"]);
  });

  it("clamps a monthly anchor on the 31st without drifting", () => {
    expect(days("FREQ=MONTHLY", "2026-01-31")).toEqual(["2026-03-31"]);
  });

  it("numbers a fast-forwarded series from its anchor", () => {
    const [first] = expandRecurrence(
      event({
        recurrence: "FREQ=DAILY",
        start: at("2026-01-01T09:00:00"),
        end: at("2026-01-01T10:00:00"),
      }),
      range,
      zone,
    );

    expect(first?.recurrenceIndex).toBe(59);
  });

  it("keeps wall-clock time across a daylight saving change", () => {
    const occurrences = expandRecurrence(
      event({
        recurrence: "FREQ=DAILY;COUNT=2",
        start: at("2026-03-07T14:00:00"),
        end: at("2026-03-07T15:00:00"),
      }),
      range,
      { timeZone: "America/New_York" },
    );

    expect(occurrences.map((item) => item.start.getUTCHours())).toEqual([14, 13]);
  });

  it("rejects unsupported parts", () => {
    expect(() => parseRRuleString("FREQ=DAILY;BYSETPOS=1")).toThrow(EventCalendarRecurrenceError);
    expect(() => parseRRuleString("FREQ=DAILY;UNTIL=soon")).toThrow("UNTIL=soon");
  });
});

describe("DOM narrowing", () => {
  const tree = (): Element => {
    const root = document.createElement("div");
    root.innerHTML = "<b data-hit></b><svg data-hit></svg><i data-hit></i>";
    return root;
  };

  it("keeps only HTML elements, in document order", () => {
    expect(queryHtmlElements(tree(), "[data-hit]").map((element) => element.tagName)).toEqual(["B", "I"]);
  });

  it("treats a missing or non-HTML element as absent", () => {
    const root = tree();

    expect(asHtmlElement(root.querySelector("b"))).toBe(root.querySelector("b"));
    expect(asHtmlElement(root.querySelector("svg"))).toBeNull();
    expect(asHtmlElement(null)).toBeNull();
  });
});
