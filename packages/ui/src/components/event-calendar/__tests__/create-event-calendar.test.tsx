import { createEventCalendar } from "@repo/ui/components/event-calendar/create-event-calendar";
import { EventCalendar } from "@repo/ui/components/event-calendar/event-calendar";
import { EventCalendarContent } from "@repo/ui/components/event-calendar/event-calendar-content";
import type { CalendarEvent, EventCalendarOccurrence } from "@repo/ui/components/event-calendar/event-calendar-types";
import { render, renderHook } from "@testing-library/react";
import type * as React from "react";

interface Booking {
  readonly guest: string;
}

const day = new Date("2026-03-18T12:00:00Z");

const event = (id: string, from: string, to: string, allDay: boolean): CalendarEvent<Booking> => ({
  id,
  title: id,
  start: new Date(from),
  end: new Date(to),
  allDay,
  data: { guest: `guest of ${id}` },
});

const EVENTS = [
  event("stay", "2026-03-18T09:00:00Z", "2026-03-18T10:00:00Z", false),
  event("trip", "2026-03-17T00:00:00Z", "2026-03-20T00:00:00Z", true),
];

const kit = createEventCalendar<Booking>();

const guest = (occurrence: EventCalendarOccurrence<Booking>): string | undefined => occurrence.event.data?.guest;

const inKit = <TResult,>(use: () => TResult, events: readonly CalendarEvent<Booking>[] = EVENTS) =>
  renderHook(use, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <kit.EventCalendar timeZone="UTC" view="week" date={day} now={day} events={events}>
        {children}
      </kit.EventCalendar>
    ),
  });

describe("createEventCalendar", () => {
  it("hands every hook the consumer’s own event data", () => {
    const { result } = inKit(() => ({
      calendar: kit.useEventCalendar(),
      occurrences: kit.useEventCalendarOccurrences(),
      day: kit.useEventCalendarDay(day),
      week: kit.useEventCalendarWeek(day),
    }));
    const { calendar, occurrences } = result.current;

    expect(calendar.state.events.map((one) => one.data?.guest)).toEqual(["guest of stay", "guest of trip"]);
    expect(calendar.api.getOccurrencesForDay(day).map(guest)).toEqual(["guest of trip", "guest of stay"]);
    expect(calendar.api.findOverlapping({ start: day, end: new Date("2026-03-19T00:00:00Z") }).map(guest)).toEqual([
      "guest of trip",
    ]);
    expect(occurrences.map(guest)).toEqual(["guest of trip", "guest of stay"]);
    expect(result.current.day.segments.timed.map((segment) => guest(segment.occurrence))).toEqual(["guest of stay"]);
    expect(result.current.day.segments.allDay.map((segment) => guest(segment.occurrence))).toEqual(["guest of trip"]);
    expect(result.current.week.bars.map((bar) => guest(bar.occurrence))).toEqual(["guest of trip"]);
  });

  it("types the render props of its calendar, around the package’s own views", () => {
    const { container } = render(
      <kit.EventCalendar
        timeZone="UTC"
        view="day"
        date={day}
        now={day}
        events={EVENTS}
        renderEvent={({ occurrence }) => <span>{`render ${guest(occurrence) ?? "nobody"}`}</span>}
      >
        <EventCalendarContent />
      </kit.EventCalendar>,
    );

    expect(container).toHaveTextContent("render guest of stay");
  });

  it("skips what a nested calendar holds that its own events do not", () => {
    const { result } = renderHook(() => kit.useEventCalendarOccurrences(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <kit.EventCalendar timeZone="UTC" view="week" date={day} now={day} events={[]}>
          <EventCalendar timeZone="UTC" view="week" date={day} now={day} events={EVENTS}>
            {children}
          </EventCalendar>
        </kit.EventCalendar>
      ),
    });

    expect(result.current).toEqual([]);
  });

  it("refuses to be read outside its own EventCalendar", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => renderHook(() => kit.useEventCalendarOccurrences())).toThrow("this createEventCalendar's <EventCalendar>");
    vi.restoreAllMocks();
  });
});
