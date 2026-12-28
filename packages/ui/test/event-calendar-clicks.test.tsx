import { useEventCalendar } from "@repo/ui/components/event-calendar/event-calendar";
import { EventCalendarMonthView } from "@repo/ui/components/event-calendar/event-calendar-month-view";
import { EventCalendarResourceView } from "@repo/ui/components/event-calendar/event-calendar-resource-view";
import { EventCalendarTimeGutter, EventCalendarWeekView } from "@repo/ui/components/event-calendar/event-calendar-time-grid";
import { fireEvent, render } from "@testing-library/react";

import { CalendarHarness, ResizeObserverStub, testRect } from "./event-calendar-test-harness";

beforeEach((): void => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});
afterEach((): void => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function all(selector: string): HTMLElement[] {
  const found = Array.from(document.querySelectorAll<HTMLElement>(selector));
  expect(found.length).toBeGreaterThan(0);
  return found;
}

describe("month view presses", () => {
  it("leaves keys and presses on its chips to the chips", () => {
    const onSlotClick = vi.fn();
    render(
      <CalendarHarness onSlotClick={onSlotClick} offDays>
        <EventCalendarMonthView />
      </CalendarHarness>,
    );
    const [chip = document.body] = all('[data-slot="event-calendar-event"]');

    fireEvent.keyDown(chip, { key: "Enter" });
    fireEvent.pointerDown(chip, { button: 0, pointerId: 1 });
    const cell = chip.closest<HTMLElement>('[data-slot="event-calendar-month-cell"]') ?? document.body;
    fireEvent.click(cell);

    expect(onSlotClick).not.toHaveBeenCalled();
  });
});

describe("month view cells", () => {
  it("start a draft and pick the day, with off days switched on by the reader", () => {
    const onSlotClick = vi.fn();
    render(
      <CalendarHarness onSlotClick={onSlotClick} viewSettings={{ offDays: true }}>
        <EventCalendarMonthView />
      </CalendarHarness>,
    );
    const cell = document.querySelector<HTMLElement>('[data-ec-day-key="2026-03-10"]') ?? document.body;

    fireEvent.pointerDown(cell, { button: 0, pointerId: 1 });
    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.click(cell);

    expect(onSlotClick).toHaveBeenCalledWith(expect.objectContaining({ allDay: true, view: "month" }), expect.anything());
    all("[data-off-day], [data-off]");
  });
});

describe("resource view clicks", () => {
  it("names the resource of the clicked slot, timed or all day", () => {
    const onSlotClick = vi.fn();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(testRect(0, 0, 100, 0));
    render(
      <CalendarHarness view="resource" resources={[{ id: "room", title: "Room" }]} onSlotClick={onSlotClick}>
        <EventCalendarResourceView />
      </CalendarHarness>,
    );

    for (const column of all('[data-slot="event-calendar-day-column"]')) {
      fireEvent.click(column, { clientY: 0 });
    }
    for (const cell of all('[data-slot="event-calendar-all-day-cell"]')) {
      fireEvent.click(cell);
    }

    expect(onSlotClick).toHaveBeenCalledWith(expect.objectContaining({ resourceId: "room", allDay: false }), expect.anything());
    expect(onSlotClick).toHaveBeenCalledWith(expect.objectContaining({ resourceId: "room", allDay: true }), expect.anything());
  });
});

describe("week view display settings", () => {
  it("marks weekends when the reader switches off days on", () => {
    render(
      <CalendarHarness view="week" viewSettings={{ offDays: true }}>
        <EventCalendarWeekView />
      </CalendarHarness>,
    );

    all("[data-off-day], [data-off]");
  });

  it("reads the gutter off the next day when the first one is short", () => {
    render(
      <CalendarHarness view="week" timeZone="America/New_York">
        <EventCalendarTimeGutter days={[new Date("2026-03-08T05:00:00Z")]} slots={[180]} startHour={0} interval={60} />
      </CalendarHarness>,
    );

    expect(document.querySelector('[data-slot="event-calendar-time-gutter"]')).toHaveTextContent("3 AM");
  });
});

describe("readLatest", () => {
  it("refuses to be read before the calendar has committed", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Early = (): null => {
      useEventCalendar().internals.readLatest();
      return null;
    };

    expect(() =>
      render(
        <CalendarHarness>
          <Early />
        </CalendarHarness>,
      ),
    ).toThrow("has not committed yet");
  });
});
