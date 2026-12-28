import type { CalendarEvent, EventCalendarSlotDraft } from "@repo/ui-kit-logic";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as React from "react";

import type { EventCalendarClock } from "../../lib/event-calendar";
import { EventCalendar, type EventCalendarProps } from "../event-calendar";

// New York skips 02:00–03:00 on Sunday 8 March 2026 and repeats 01:00–02:00 on Sunday 1 November 2026.
const ZONE = "America/New_York";

const at = (iso: string): Date => new Date(iso);

function calendar(today: string, overrides: Partial<EventCalendarProps> = {}): React.JSX.Element {
  const clock: EventCalendarClock = { nowEpochMs: (): number => at(today).getTime() };
  return <EventCalendar clock={clock} timeZone={ZONE} dayStartHour={0} dayEndHour={5} view="day" {...overrides} />;
}

/** A finger on the time grid, `y` points from its top. */
function touch(y: number, dy: number, timestamp: number): object {
  const record = {
    touchActive: true,
    startPageX: 0,
    startPageY: y - dy,
    startTimeStamp: 0,
    currentPageX: 0,
    currentPageY: y,
    currentTimeStamp: timestamp,
    previousPageX: 0,
    previousPageY: y - dy,
    previousTimeStamp: 0,
  };
  return {
    nativeEvent: {
      locationX: 10,
      locationY: y,
      pageX: 0,
      pageY: y,
      touches: [{ pageX: 0, pageY: y }],
      changedTouches: [{ pageX: 0, pageY: y }],
      timestamp,
    },
    touchHistory: { indexOfSingleActiveTouch: 0, mostRecentTimeStamp: timestamp, numberActiveTouches: 1, touchBank: [record] },
  };
}

/** The hour labels down the side of the grid (hidden from assistive technology, as each event says its own time). */
const hourLabels = (): string[] =>
  screen
    .getAllByText(/^\d{1,2}\s?(AM|PM)$/i, { includeHiddenElements: true })
    .map((label): string => String(label.props.children));

beforeEach((): void => {
  jest.useFakeTimers();
});

afterEach((): void => {
  jest.useRealTimers();
});

describe("EventCalendar on the days the clocks change", () => {
  it.each([
    ["spring forward", "2026-03-08T12:00:00-04:00"],
    ["fall back", "2026-11-01T12:00:00-05:00"],
  ])("shows each hour once down the side on %s", async (_name, today) => {
    await render(calendar(today));
    const onThatDay = hourLabels();
    await screen.unmount();
    await render(calendar("2026-06-17T12:00:00-04:00"));

    expect(onThatDay).toEqual(hourLabels());
  });

  it.each([
    ["spring forward", "2026-03-08T12:00:00-04:00", "2026-03-08T03:00:00-04:00", "2026-03-08T04:00:00-04:00"],
    ["fall back", "2026-11-01T12:00:00-05:00", "2026-11-01T03:00:00-05:00", "2026-11-01T04:00:00-05:00"],
  ])("places an event at the hour the clock shows on %s", async (_name, today, start, end) => {
    const events: readonly CalendarEvent[] = [{ id: "a", title: "Standup", start: at(start), end: at(end) }];
    await render(calendar(today, { events }));
    const changed = screen.getByRole("button", { name: /^Standup/ });
    const onThatDay = changed.props.style;
    await screen.unmount();
    const plain: readonly CalendarEvent[] = [
      { id: "a", title: "Standup", start: at("2026-06-17T03:00:00-04:00"), end: at("2026-06-17T04:00:00-04:00") },
    ];
    await render(calendar("2026-06-17T12:00:00-04:00", { events: plain }));

    expect(onThatDay).toEqual(screen.getByRole("button", { name: /^Standup/ }).props.style);
  });

  it("keeps the length of a slot drawn inside the skipped hour", async () => {
    const onSelectSlot = jest.fn<undefined, [EventCalendarSlotDraft]>();
    await render(calendar("2026-03-08T12:00:00-04:00", { onSelectSlot, slotMinutes: 30 }));
    const day = screen.getByLabelText("Sun 8");
    await fireEvent(day, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 240 } } });

    // 96 pt is 02:00 (two 48 pt hours down); the drag ends inside the 02:00–02:30 slot, which the clock never shows.
    await act(async (): Promise<void> => {
      await fireEvent(day, "responderGrant", touch(97, 0, 1));
      await fireEvent(day, "responderMove", touch(110, 13, 2));
      await fireEvent(day, "responderRelease", touch(110, 13, 3));
    });

    const slot = onSelectSlot.mock.calls.at(0)?.at(0);
    expect(slot).toBeDefined();
    expect((slot?.end.getTime() ?? 0) - (slot?.start.getTime() ?? 0)).toBe(30 * 60 * 1000);
  });
});
