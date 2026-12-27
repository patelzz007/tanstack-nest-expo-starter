import {
  EventCalendarRecurrenceError,
  expandRecurrence,
  formatRRuleString,
  MAX_OCCURRENCES,
  parseRRuleString,
} from "@repo/ui/components/event-calendar/event-calendar-recurrence";
import type {
  CalendarEvent,
  EventCalendarOccurrence,
  EventCalendarRecurrenceRule,
} from "@repo/ui/components/event-calendar/event-calendar-types";

const at = (iso: string): Date => new Date(`${iso}Z`);

const series = (
  recurrence: EventCalendarRecurrenceRule | string | undefined,
  start = "2026-03-02T09:00:00",
  end = "2026-03-02T10:00:00",
): CalendarEvent => ({
  id: "e",
  title: "Series",
  start: at(start),
  end: at(end),
  recurrence,
});

const expand = (
  event: CalendarEvent,
  from = "2026-01-01T00:00:00",
  to = "2027-01-01T00:00:00",
  timeZone = "UTC",
): EventCalendarOccurrence[] => expandRecurrence(event, { start: at(from), end: at(to) }, { timeZone });

const days = (occurrences: EventCalendarOccurrence[]): string[] =>
  occurrences.map((item) => item.start.toISOString().slice(0, 10));

const indexes = (occurrences: EventCalendarOccurrence[]): (number | undefined)[] =>
  occurrences.map((item) => item.recurrenceIndex);

describe("parseRRuleString", () => {
  it("reads every supported part, ignoring case, the prefix and empty segments", () => {
    const rule = parseRRuleString(
      " rrule:freq=monthly;INTERVAL=2;COUNT=5;BYDAY=mo,2TU,-1FR;BYMONTHDAY=1,-1;BYMONTH=3,4;WKST=su;",
    );

    expect(rule).toEqual({
      freq: "monthly",
      interval: 2,
      count: 5,
      byWeekday: ["MO", { day: "TU", ordinal: 2 }, { day: "FR", ordinal: -1 }],
      byMonthDay: [1, -1],
      byMonth: [3, 4],
      weekStart: "SU",
    });
  });

  it.each(["daily", "weekly", "yearly"])("accepts FREQ=%s", (freq) => {
    expect(parseRRuleString(`FREQ=${freq.toUpperCase()}`).freq).toBe(freq);
  });

  it("clamps unreadable INTERVAL and COUNT values to one", () => {
    expect(parseRRuleString("FREQ=DAILY;INTERVAL=x;COUNT=-3")).toMatchObject({
      interval: 1,
      count: 1,
    });
    expect(parseRRuleString("FREQ=DAILY;COUNT=x").count).toBe(1);
  });

  it.each([
    ["FREQ=HOURLY", "FREQ=HOURLY"],
    ["FREQ", "FREQ="],
    ["FREQ=DAILY;BYDAY=XX", "BYDAY=XX"],
    ["FREQ=DAILY;BYDAY=1", "BYDAY=1"],
    ["FREQ=DAILY;BYMONTHDAY=x", "BYMONTHDAY=x"],
    ["FREQ=DAILY;BYMONTH=x", "BYMONTH=x"],
    ["FREQ=DAILY;WKST=XX", "WKST=XX"],
    ["FREQ=DAILY;BYSETPOS=1", "BYSETPOS"],
    ["COUNT=2", "missing FREQ"],
    ["FREQ=DAILY;UNTIL=tomorrow", "UNTIL=tomorrow"],
    ["FREQ=DAILY;UNTIL=20269999T000000Z", "UNTIL=20269999T000000Z"],
  ])("rejects %s", (input, part) => {
    expect(() => parseRRuleString(input)).toThrow(EventCalendarRecurrenceError);
    expect(() => parseRRuleString(input)).toThrow(`Unsupported recurrence part: ${part}.`);
  });

  it.each(["20260230", "20270229", "20260431", "20260310T240000", "20260230T000000Z"])(
    "rejects UNTIL=%s instead of rolling it over",
    (until) => {
      const line = `FREQ=DAILY;UNTIL=${until}`;
      expect(() => parseRRuleString(line)).toThrow(`UNTIL=${until}`);
      expect(() => parseRRuleString(line, "UTC")).toThrow(`UNTIL=${until}`);
    },
  );

  it("rejects an UNTIL in a time zone that does not exist", () => {
    expect(() => parseRRuleString("FREQ=DAILY;UNTIL=20260305", "Not/AZone")).toThrow("UNTIL=20260305");
  });

  it("reads a UTC UNTIL, and a zoneless one as wall time in the display zone", () => {
    expect(parseRRuleString("FREQ=DAILY;UNTIL=20260305T120000Z").until).toEqual(at("2026-03-05T12:00:00"));
    expect(parseRRuleString("FREQ=DAILY;UNTIL=20260305", "Asia/Tokyo").until).toEqual(at("2026-03-05T14:59:59"));
    expect(parseRRuleString("FREQ=DAILY;UNTIL=20260305t010203").until).toEqual(new Date(2026, 2, 5, 1, 2, 3));
  });
});

describe("formatRRuleString", () => {
  it("writes only the frequency for a bare rule", () => {
    expect(formatRRuleString({ freq: "daily", interval: 1, byWeekday: [], byMonthDay: [], byMonth: [] })).toBe("FREQ=DAILY");
  });

  it("round-trips every part", () => {
    const line = "FREQ=MONTHLY;INTERVAL=2;COUNT=3;UNTIL=20260102T030405Z;BYDAY=MO,-1FR;BYMONTHDAY=1,-1;BYMONTH=3;WKST=SU";

    expect(formatRRuleString(parseRRuleString(line))).toBe(line);
  });
});

describe("expandRecurrence without a rule", () => {
  it("yields the event when it intersects the range, and nothing otherwise", () => {
    const event = series(undefined);

    expect(expand(event)).toEqual([expect.objectContaining({ isRecurring: false, allDay: false })]);
    expect(expand(event, "2026-04-01T00:00:00")).toEqual([]);
  });

  it("keeps a zero-length milestone on the first instant of the range only", () => {
    const milestone = series(undefined, "2026-03-02T00:00:00", "2026-03-02T00:00:00");

    expect(expand(milestone, "2026-03-02T00:00:00")).toHaveLength(1);
    expect(expand(milestone, "2026-03-02T00:00:01")).toHaveLength(0);
  });
});

describe("expandRecurrence", () => {
  it("steps daily by the interval and stops at COUNT", () => {
    const result = expand(series("FREQ=DAILY;INTERVAL=2;COUNT=3"));

    expect(days(result)).toEqual(["2026-03-02", "2026-03-04", "2026-03-06"]);
    expect(indexes(result)).toEqual([0, 1, 2]);
  });

  it("stops at an inclusive UNTIL", () => {
    expect(days(expand(series("FREQ=DAILY;UNTIL=20260304T090000Z")))).toEqual(["2026-03-02", "2026-03-03", "2026-03-04"]);
    // UNTIL before the period's own start ends the series without reading it.
    expect(days(expand(series("FREQ=DAILY;UNTIL=20260302T093000Z")))).toEqual(["2026-03-02"]);
    // UNTIL inside a period cuts that period short.
    expect(days(expand(series("FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20260304T090000Z")))).toEqual(["2026-03-02", "2026-03-04"]);
  });

  it("honours COUNT inside a period", () => {
    expect(days(expand(series("FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=2")))).toEqual(["2026-03-02", "2026-03-04"]);
  });

  it("counts an excluded instant and appends extra dates once, in order", () => {
    const result = expand(
      series({
        freq: "daily",
        count: 3,
        exDates: [at("2026-03-03T09:00:00")],
        rDates: [
          at("2026-03-10T09:00:00"),
          at("2026-03-01T09:00:00"),
          at("2026-03-02T09:00:00"),
          at("2026-03-03T09:00:00"),
          at("2025-01-01T09:00:00"),
          at("2028-01-01T09:00:00"),
        ],
      }),
    );

    expect(days(result)).toEqual(["2026-03-01", "2026-03-02", "2026-03-04", "2026-03-10"]);
    expect(indexes(result)).toEqual([4, 0, 2, 3]);
  });

  it("lands on the visible range of an old series with exact ordinals", () => {
    const result = expand(series("FREQ=DAILY"), "2026-06-01T00:00:00", "2026-06-03T00:00:00");

    expect(days(result)).toEqual(["2026-06-01", "2026-06-02"]);
    expect(indexes(result)).toEqual([91, 92]);
  });

  it("counts a partial first week when fast-forwarding a weekly series", () => {
    // DTSTART is Wednesday, so only Wednesday and Friday belong to week 0.
    const result = expand(
      series("FREQ=WEEKLY;BYDAY=MO,WE,FR,FR", "2026-03-04T09:00:00", "2026-03-04T10:00:00"),
      "2026-05-04T00:00:00",
      "2026-05-05T00:00:00",
    );

    expect(days(result)).toEqual(["2026-05-04"]);
    expect(indexes(result)).toEqual([26]);
  });

  it("steps a plain weekly series", () => {
    expect(days(expand(series("FREQ=WEEKLY;COUNT=2")))).toEqual(["2026-03-02", "2026-03-09"]);
  });

  it("lets WKST decide which days share a biweekly period", () => {
    const line = "FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,SU;COUNT=4";
    const start = "2026-03-03T09:00:00";
    const end = "2026-03-03T10:00:00";

    expect(days(expand(series(line, start, end)))).toEqual(["2026-03-03", "2026-03-08", "2026-03-17", "2026-03-22"]);
    expect(days(expand(series(`${line};WKST=SU`, start, end)))).toEqual(["2026-03-03", "2026-03-15", "2026-03-17", "2026-03-29"]);
  });

  it("rejects an ordinal weekday on a weekly rule", () => {
    expect(() => expand(series("FREQ=WEEKLY;BYDAY=2MO"))).toThrow("BYDAY ordinal outside");
  });

  it("clamps the anchor day to the month end", () => {
    const result = expand(series("FREQ=MONTHLY;COUNT=3", "2026-01-31T09:00:00", "2026-01-31T10:00:00"));

    expect(days(result)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  });

  it("counts negative month days from the end and skips missing ones", () => {
    expect(days(expand(series("FREQ=MONTHLY;BYMONTHDAY=-1,31,45;COUNT=3")))).toEqual(["2026-03-31", "2026-04-30", "2026-05-31"]);
  });

  it("resolves ordinal and plain weekdays inside a month", () => {
    expect(days(expand(series("FREQ=MONTHLY;BYDAY=2TU,-1FR,9MO;COUNT=4")))).toEqual([
      "2026-03-10",
      "2026-03-27",
      "2026-04-14",
      "2026-04-24",
    ]);
    expect(days(expand(series("FREQ=MONTHLY;BYDAY=MO;COUNT=6")))).toEqual([
      "2026-03-02",
      "2026-03-09",
      "2026-03-16",
      "2026-03-23",
      "2026-03-30",
      "2026-04-06",
    ]);
  });

  it("intersects BYMONTHDAY with BYDAY", () => {
    expect(days(expand(series("FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13;COUNT=2")))).toEqual(["2026-03-13", "2026-11-13"]);
  });

  it("sums uneven periods when fast-forwarding a monthly series", () => {
    const result = expand(series("FREQ=MONTHLY;BYDAY=MO"), "2026-07-01T00:00:00", "2026-07-07T00:00:00");

    expect(days(result)).toEqual(["2026-07-06"]);
    expect(indexes(result)).toEqual([18]);
  });

  it("expands yearly rules across months, defaulting to the anchor month", () => {
    const wide: [string, string] = ["2026-01-01T00:00:00", "2029-01-01T00:00:00"];

    expect(days(expand(series("FREQ=YEARLY"), ...wide))).toEqual(["2026-03-02", "2027-03-02", "2028-03-02"]);
    expect(days(expand(series("FREQ=YEARLY;BYMONTH=11,3,3,13;BYDAY=4TH;COUNT=3"), ...wide))).toEqual([
      "2026-03-26",
      "2026-11-26",
      "2027-03-25",
    ]);
    expect(days(expand(series("FREQ=YEARLY;BYMONTHDAY=5;COUNT=1"), ...wide))).toEqual(["2026-03-05"]);
  });

  it("fast-forwards a yearly series", () => {
    const result = expand(series("FREQ=YEARLY;BYMONTH=3,11"), "2035-01-01T00:00:00", "2036-01-01T00:00:00");

    expect(days(result)).toEqual(["2035-03-02", "2035-11-02"]);
    expect(indexes(result)).toEqual([18, 19]);
  });

  it("counts one per period when fast-forwarding yearly and monthly series", () => {
    expect(indexes(expand(series("FREQ=YEARLY"), "2030-01-01T00:00:00", "2031-01-01T00:00:00"))).toEqual([4]);
    expect(indexes(expand(series("FREQ=MONTHLY"), "2027-03-01T00:00:00", "2027-04-01T00:00:00"))).toEqual([12]);
  });

  it("narrows a daily series with BYMONTH, BYMONTHDAY and BYDAY without spending COUNT", () => {
    expect(days(expand(series("FREQ=DAILY;BYDAY=MO;COUNT=2")))).toEqual(["2026-03-02", "2026-03-09"]);
    expect(days(expand(series("FREQ=DAILY;BYMONTH=4;COUNT=2")))).toEqual(["2026-04-01", "2026-04-02"]);
    expect(days(expand(series("FREQ=DAILY;BYMONTHDAY=-1,15;COUNT=3")))).toEqual(["2026-03-15", "2026-03-31", "2026-04-15"]);
    expect(days(expand(series({ freq: "daily", count: 1, byWeekday: [{ day: "TU", ordinal: 1 }] })))).toEqual(["2026-03-03"]);
  });

  it("sums filtered periods when fast-forwarding", () => {
    const result = expand(series("FREQ=DAILY;BYDAY=MO"), "2026-05-01T00:00:00", "2026-05-05T00:00:00");

    expect(days(result)).toEqual(["2026-05-04"]);
    expect(indexes(result)).toEqual([9]);
  });

  it("caps a huge window and gives up on a rule that can never match", () => {
    const many = expand(series("FREQ=DAILY"), "2026-01-01T00:00:00", "2040-01-01T00:00:00");

    expect(many).toHaveLength(MAX_OCCURRENCES);
    expect(expand(series("FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30"), "2026-01-01T00:00:00", "2090-01-01T00:00:00")).toEqual([]);
  });

  it("keeps a whole-day span at the same number of days across a DST change", () => {
    // 2026-03-29 is spring forward in London.
    const event: CalendarEvent = {
      id: "e",
      title: "Offsite",
      start: at("2026-03-21T00:00:00"),
      end: at("2026-03-24T00:00:00"),
      allDay: true,
      recurrence: "FREQ=WEEKLY;COUNT=2",
    };
    const [, second] = expand(event, "2026-01-01T00:00:00", "2027-01-01T00:00:00", "Europe/London");

    expect(second?.start).toEqual(at("2026-03-28T00:00:00"));
    expect(second?.end).toEqual(at("2026-03-30T23:00:00"));
    expect(second?.allDay).toBe(true);
  });

  it("keeps a span that is not whole days at its absolute length", () => {
    const [first] = expand(series("FREQ=DAILY;COUNT=1", "2026-03-02T09:00:00", "2026-03-03T10:00:00"));

    expect(first?.end).toEqual(at("2026-03-03T10:00:00"));
  });
});
