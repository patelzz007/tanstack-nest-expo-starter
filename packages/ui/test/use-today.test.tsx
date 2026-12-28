import { Calendar } from "@repo/ui/components/calendar";
import { EventCalendar } from "@repo/ui/components/event-calendar/event-calendar";
import { EventCalendarTimeGutter } from "@repo/ui/components/event-calendar/event-calendar-time-grid";
import { useToday } from "@repo/ui/hooks/use-today";
import { act, render, renderHook, screen } from "@testing-library/react";
import type * as React from "react";

const HOUR = 60 * 60 * 1000;

/** A calendar that offers no day up to and including today. */
function FutureDaysCalendar(): React.JSX.Element {
  const today = useToday();
  return <Calendar mode="single" disabled={[{ before: today }, today]} />;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 5, 15, 23));
});

afterEach(() => {
  vi.useRealTimers();
});

function passHours(hours: number): void {
  act(() => {
    vi.advanceTimersByTime(hours * HOUR);
  });
}

describe("useToday", () => {
  it("moves to the next day at each midnight and stops waiting on unmount", () => {
    const { result, unmount } = renderHook(() => useToday());
    expect(result.current).toEqual(new Date(2026, 5, 15));

    passHours(1);
    expect(result.current).toEqual(new Date(2026, 5, 16));

    passHours(24);
    expect(result.current).toEqual(new Date(2026, 5, 17));

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reads the day in the time zone it is given", () => {
    vi.setSystemTime(new Date("2026-06-15T11:00:00Z"));
    const { result } = renderHook(() => useToday("Pacific/Auckland"));

    // 23:00 on the 15th in Auckland (UTC+12)
    expect(result.current.getTime()).toBe(Date.parse("2026-06-14T12:00:00Z"));

    passHours(1);

    expect(result.current.getTime()).toBe(Date.parse("2026-06-15T12:00:00Z"));
  });

  it("disables yesterday in an open calendar once midnight passes", () => {
    render(<FutureDaysCalendar />);
    const fifteenth = screen.getByRole("button", { name: /June 15th, 2026/ });
    // today itself is disabled, tomorrow is not
    const sixteenth = screen.getByRole("button", { name: /June 16th, 2026/ });
    expect(fifteenth).toBeDisabled();
    expect(sixteenth).toBeEnabled();

    passHours(1);

    expect(screen.getByRole("button", { name: /June 16th, 2026/ })).toBeDisabled();
  });

  it("dates an empty time gutter with the calendar zone's day, also after midnight", () => {
    vi.setSystemTime(new Date("2026-06-15T11:00:00Z"));
    const days: Date[] = [];
    const slots = [720];
    const times: number[] = [];
    render(
      <EventCalendar
        events={[]}
        view="week"
        date={new Date("2026-06-15T11:00:00Z")}
        timeZone="Pacific/Auckland"
        renderTimeGutterSlot={({ time }) => {
          times.push(time.getTime());
          return null;
        }}
      >
        <EventCalendarTimeGutter days={days} slots={slots} startHour={0} interval={60} />
      </EventCalendar>,
    );
    // 23:00 on the 15th in Auckland (UTC+12); the slot is noon of that day
    expect(times.at(-1)).toBe(Date.parse("2026-06-15T00:00:00Z"));

    passHours(1);

    expect(times.at(-1)).toBe(Date.parse("2026-06-16T00:00:00Z"));
  });
});
