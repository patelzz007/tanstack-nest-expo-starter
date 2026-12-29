import { describe, expect, it } from "vite-plus/test";

import { getViewDateRange } from "../../src/event-calendar/event-calendar-lib";
import { parseRRuleString } from "../../src/event-calendar/event-calendar-recurrence";

// America/Santiago puts its clocks forward at midnight: 2026-09-06 starts at 01:00.
const SANTIAGO = "America/Santiago";

describe("event calendar ranges where midnight is skipped", (): void => {
  it("ends a day view on the start of the next day", (): void => {
    const range = getViewDateRange("day", new Date("2026-09-06T12:00:00Z"), {
      timeZone: SANTIAGO,
      weekStartsOn: 0,
      dayCount: 3,
      agendaDayCount: 30,
      fixedWeeks: true,
    });

    expect(range.activeRange.end.getTime()).toBe(new Date("2026-09-07T03:00:00Z").getTime());
  });
});

describe("event calendar UNTIL", (): void => {
  it("rejects a date that does not exist", (): void => {
    expect((): void => {
      parseRRuleString("FREQ=DAILY;UNTIL=20260230");
    }).toThrow("UNTIL=20260230");
  });
});
