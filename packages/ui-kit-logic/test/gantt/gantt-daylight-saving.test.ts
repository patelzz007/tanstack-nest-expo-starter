import { describe, expect, it } from "vite-plus/test";

import { computeCreateGestureRange } from "../../src/gantt/gantt-gesture-math";
import { GANTT_LABELS_EN } from "../../src/gantt/gantt-i18n";
import { getGanttDateRange } from "../../src/gantt/gantt-lib";
import { parseRRuleString } from "../../src/gantt/gantt-recurrence";
import { buildTimelineAxis, type TimelineAxisInput } from "../../src/gantt/gantt-view-layout";

// America/Santiago puts its clocks forward at midnight: 2026-09-06 starts at 01:00, so a range built by adding
// days to a midnight carries the 01:00 with it.
const SANTIAGO = "America/Santiago";

const at = (iso: string): Date => new Date(iso);

describe("gantt ranges where midnight is skipped", (): void => {
  it("ends every range on the start of a day", (): void => {
    const day = getGanttDateRange("day", at("2026-09-06T12:00:00Z"), { timeZone: SANTIAGO, weekStartsOn: 0 });

    expect(day.visibleRange.end.getTime()).toBe(at("2026-09-07T03:00:00Z").getTime());
  });
});

describe("gantt UNTIL", (): void => {
  it("rejects a date that does not exist", (): void => {
    expect((): void => {
      parseRRuleString("FREQ=DAILY;UNTIL=20260230");
    }).toThrow("UNTIL=20260230");
  });
});

describe("gantt drag-create on the day the clocks change", (): void => {
  it("gives a bare click a whole day that ends at midnight", (): void => {
    const axis = {
      rangeStartMs: at("2026-03-29T00:00:00Z").getTime(),
      rangeEndMs: at("2026-03-30T23:00:00Z").getTime(),
      left: 0,
      right: 470,
      isRtl: false,
      snapMin: 1440,
    };

    const range = computeCreateGestureRange({ axis, anchorX: 10, pointerX: 10, timeZone: "Europe/London", slotDuration: 30 });

    expect(range.end.getTime()).toBe(at("2026-03-29T23:00:00Z").getTime());
  });
});

// Australia/Lord_Howe changes its clocks by half an hour on 2026-10-04.
describe("gantt hour labels after a half-hour clock change", (): void => {
  it("shows the minutes once an hour step lands off the hour", (): void => {
    const input: TimelineAxisInput = {
      scale: "day",
      interval: 60,
      range: getGanttDateRange("day", at("2026-10-04T12:00:00Z"), { timeZone: "Australia/Lord_Howe", weekStartsOn: 0 })
        .visibleRange,
      timeZone: "Australia/Lord_Howe",
      weekStartsOn: 0,
      formats: GANTT_LABELS_EN.formats,
      labels: GANTT_LABELS_EN,
      offDays: false,
      todayKey: null,
    };

    const labels = buildTimelineAxis(input).units.map((unit): string => unit.label);

    expect(labels).toContain("1 AM");
    expect(labels).toContain("2:30");
  });
});
