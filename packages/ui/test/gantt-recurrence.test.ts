import {
  expandRecurrence,
  formatRRuleString,
  GanttRecurrenceError,
  MAX_OCCURRENCES,
  parseRRuleString,
} from "@repo/ui/components/gantt/gantt-recurrence";
import type { GanttEvent, GanttRecurrenceRule } from "@repo/ui/components/gantt/gantt-types";

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-18T12:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (iso: string): Date => new Date(`${iso}Z`);
const zone = { timeZone: "UTC" };
const march = { start: at("2026-03-01T00:00:00"), end: at("2026-04-01T00:00:00") };

/** A one hour event on Monday 2 March 2026. */
const event = (overrides: Partial<GanttEvent> = {}): GanttEvent => ({
  id: "e",
  title: "Sync",
  start: at("2026-03-02T09:00:00"),
  end: at("2026-03-02T10:00:00"),
  ...overrides,
});

/** ISO days of the instances a series puts into a range. */
const days = (overrides: Partial<GanttEvent>, range = march): string[] =>
  expandRecurrence(event(overrides), range, zone).map((item) => item.start.toISOString().slice(0, 10));

/** An instant with no duration. */
const milestone = (iso: string): Partial<GanttEvent> => ({ start: at(iso), end: at(iso) });

describe("parseRRuleString", () => {
  it("reads every supported part and writes it back", () => {
    const line = "FREQ=MONTHLY;INTERVAL=3;COUNT=5;UNTIL=20261231T120000Z;BYDAY=MO,-1FR;BYMONTHDAY=1,15;BYMONTH=2,3;WKST=MO";

    const rule = parseRRuleString(` rrule:${line};`);

    expect(rule).toEqual({
      freq: "monthly",
      interval: 3,
      count: 5,
      until: at("2026-12-31T12:00:00"),
      byWeekday: ["MO", { day: "FR", ordinal: -1 }],
      byMonthDay: [1, 15],
      byMonth: [2, 3],
      weekStart: "MO",
    });
    expect(formatRRuleString(rule)).toBe(line);
  });

  it("writes only what a minimal rule sets", () => {
    expect(formatRRuleString({ freq: "daily", interval: 1 })).toBe("FREQ=DAILY");
  });

  it("falls back to 1 for an unreadable interval or count", () => {
    expect(parseRRuleString("FREQ=DAILY;INTERVAL=x;COUNT=0")).toMatchObject({
      interval: 1,
      count: 1,
    });
  });

  it("resolves a floating UNTIL in the given zone, or locally without one", () => {
    expect(parseRRuleString("FREQ=DAILY;UNTIL=20260310", "Asia/Tokyo").until).toEqual(at("2026-03-10T14:59:59"));
    expect(parseRRuleString("FREQ=DAILY;UNTIL=20260310T080000").until).toEqual(new Date(2026, 2, 10, 8));
  });

  it.each([
    "FREQ=HOURLY",
    "FREQ=DAILY;BYDAY=XX",
    "FREQ=DAILY;BYDAY=1X",
    "FREQ=DAILY;WKST=XX",
    "FREQ=DAILY;BYSETPOS=1",
    "FREQ",
    "INTERVAL=2",
    "FREQ=DAILY;UNTIL=soon",
    "FREQ=DAILY;UNTIL=20261340",
  ])("rejects %s", (line) => {
    expect(() => parseRRuleString(line)).toThrow(GanttRecurrenceError);
  });

  it.each(["20260230", "20270229", "20260431", "20260310T240000", "20260230T000000Z"])(
    "rejects UNTIL=%s instead of rolling it over",
    (until) => {
      const line = `FREQ=DAILY;UNTIL=${until}`;
      expect(() => parseRRuleString(line)).toThrow(`UNTIL=${until}`);
      expect(() => parseRRuleString(line, "UTC")).toThrow(`UNTIL=${until}`);
    },
  );

  it("accepts the leap day of a leap year", () => {
    expect(parseRRuleString("FREQ=DAILY;UNTIL=20280229", "UTC").until).toEqual(at("2028-02-29T23:59:59"));
  });

  it("rejects an impossible UNTIL or zone when a display zone is given", () => {
    expect(() => parseRRuleString("FREQ=DAILY;UNTIL=20261340", "UTC")).toThrow("UNTIL=20261340");
    expect(() => parseRRuleString("FREQ=DAILY;UNTIL=20260310", "Not/AZone")).toThrow(GanttRecurrenceError);
  });
});

describe("expandRecurrence without a rule", () => {
  it("returns the event only while it touches the range", () => {
    expect(days({})).toEqual(["2026-03-02"]);
    expect(days({ start: at("2026-05-01T00:00:00"), end: at("2026-05-02T00:00:00") })).toEqual([]);
    expect(expandRecurrence(event({ allDay: true }), march, zone).at(0)).toMatchObject({
      allDay: true,
      isRecurring: false,
    });
  });

  it("keeps a milestone on the range start and drops one on the range end", () => {
    expect(days(milestone("2026-03-01T00:00:00"))).toEqual(["2026-03-01"]);
    expect(days(milestone("2026-04-01T00:00:00"))).toEqual([]);
    expect(days(milestone("2026-02-01T00:00:00"))).toEqual([]);
  });
});

describe("expandRecurrence", () => {
  it.each<[string, GanttRecurrenceRule, string[]]>([
    ["daily", { freq: "daily", interval: 10 }, ["2026-03-02", "2026-03-12", "2026-03-22"]],
    ["weekly", { freq: "weekly" }, ["2026-03-02", "2026-03-09", "2026-03-16", "2026-03-23", "2026-03-30"]],
    ["monthly", { freq: "monthly" }, ["2026-03-02"]],
    ["yearly", { freq: "yearly" }, ["2026-03-02"]],
  ])("steps %s", (_name, recurrence, expected) => {
    expect(days({ recurrence })).toEqual(expected);
  });

  it.each<[string, GanttRecurrenceRule]>([
    ["BYMONTHDAY", { freq: "monthly", byMonthDay: [1] }],
    ["BYMONTH", { freq: "yearly", byMonth: [1] }],
    ["BYDAY outside FREQ=WEEKLY", { freq: "daily", byWeekday: ["MO"] }],
    ["BYDAY ordinal", { freq: "weekly", byWeekday: [{ day: "MO", ordinal: 1 }] }],
  ])("refuses %s rather than mis-expanding", (message, recurrence) => {
    expect(() => days({ recurrence })).toThrow(message);
  });

  it("numbers a fast-forwarded series the same as a fully iterated one", () => {
    // anchored on Wednesday, so Monday of the anchor week never happened
    const series = event({
      start: at("2026-01-07T09:00:00"),
      end: at("2026-01-07T10:00:00"),
      recurrence: { freq: "weekly", byWeekday: ["MO", "WE"], count: 20 },
    });
    const full = expandRecurrence(series, { start: series.start, end: march.end }, zone);
    const jumped = expandRecurrence(series, march, zone);

    expect(jumped.map((item) => item.recurrenceIndex)).toEqual(
      full.filter((item) => item.start >= march.start).map((item) => item.recurrenceIndex),
    );
    expect(jumped.at(-1)?.recurrenceIndex).toBe(19);
  });

  it("steps over the last periods before the window one by one", () => {
    const start = at("2026-02-27T09:00:00");
    const end = at("2026-02-27T10:00:00");

    expect(days({ start, end, recurrence: { freq: "daily" } })).toHaveLength(31);
    expect(days({ start, end, recurrence: { freq: "daily", count: 4 } })).toEqual(["2026-03-01", "2026-03-02"]);
  });

  it("iterates monthly steps so a clamped day does not depend on the window", () => {
    const recurrence: GanttRecurrenceRule = { freq: "monthly" };

    expect(days({ start: at("2026-01-31T09:00:00"), end: at("2026-01-31T10:00:00"), recurrence })).toEqual(["2026-03-28"]);
  });

  it("stops at UNTIL even when the series ends before the window", () => {
    expect(
      days({
        start: at("2025-01-06T09:00:00"),
        end: at("2025-01-06T10:00:00"),
        recurrence: { freq: "daily", until: at("2025-01-10T00:00:00") },
      }),
    ).toEqual([]);
    expect(
      days({
        recurrence: { freq: "weekly", byWeekday: ["MO", "FR"], until: at("2026-03-09T23:00:00") },
      }),
    ).toEqual(["2026-03-02", "2026-03-06", "2026-03-09"]);
  });

  it("keeps milestone instances by the closed-start rule", () => {
    expect(
      days({
        ...milestone("2026-02-28T00:00:00"),
        recurrence: { freq: "daily", count: 3 },
      }),
    ).toEqual(["2026-03-01", "2026-03-02"]);
  });

  it("caps one expansion, even in the middle of a week", () => {
    const range = { start: at("2026-03-02T00:00:00"), end: at("2060-01-01T00:00:00") };
    const weekly = days({ recurrence: { freq: "weekly", byWeekday: ["MO", "TU", "WE"] } }, range);

    expect(weekly).toHaveLength(MAX_OCCURRENCES);
    expect(days({ recurrence: { freq: "daily" } }, range)).toHaveLength(MAX_OCCURRENCES);
  });

  it("adds RDATE instants once, in order, skipping excluded and invisible ones", () => {
    const items = expandRecurrence(
      event({
        recurrence: {
          freq: "daily",
          count: 2,
          exDates: [at("2026-03-20T09:00:00")],
          rDates: [
            at("2026-03-10T09:00:00"),
            at("2026-03-10T09:00:00"),
            at("2026-03-01T09:00:00"),
            at("2026-03-02T09:00:00"),
            at("2026-03-20T09:00:00"),
            at("2026-05-01T09:00:00"),
            at("2026-02-01T09:00:00"),
          ],
        },
      }),
      march,
      zone,
    );

    expect(items.map((item) => [item.start.getUTCDate(), item.recurrenceIndex])).toEqual([
      [1, 3],
      [2, 0],
      [3, 1],
      [10, 2],
    ]);
  });

  it("applies the closed-start rule to milestone RDATEs", () => {
    expect(
      days({
        ...milestone("2026-03-02T00:00:00"),
        recurrence: {
          freq: "daily",
          count: 1,
          rDates: [at("2026-03-01T00:00:00"), at("2026-04-01T00:00:00"), at("2026-02-01T00:00:00")],
        },
      }),
    ).toEqual(["2026-03-01", "2026-03-02"]);
  });
});
