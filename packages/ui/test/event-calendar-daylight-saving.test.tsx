import { computeTimedDraft, computeTimedMove } from "@repo/ui/components/event-calendar/event-calendar-dnd";
import { EventCalendarWeekView } from "@repo/ui/components/event-calendar/event-calendar-time-grid";
import { render } from "@testing-library/react";

import { CalendarHarness, ResizeObserverStub } from "./event-calendar-test-harness";

const NEW_YORK = "America/New_York";

beforeEach((): void => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});
afterEach((): void => {
  vi.unstubAllGlobals();
});

function gutter(): readonly (string | null)[] {
  const column = document.querySelector('[data-slot="event-calendar-time-gutter"]');
  return Array.from(column?.children ?? [], (child: Element): string | null => child.textContent);
}

// New York skips 2:00 on 2026-03-08 and repeats 1:00 on 2026-11-01; both open their week.
describe("the event calendar where the clocks change", () => {
  it.each(["2026-03-10T12:00:00Z", "2026-11-04T12:00:00Z"])("labels each hour once in the week of %s", (date: string) => {
    render(
      <CalendarHarness view="week" timeZone={NEW_YORK} date={new Date(date)}>
        <EventCalendarWeekView dayStartHour={0} dayEndHour={4} />
      </CalendarHarness>,
    );

    expect(gutter()).toEqual(["", "1 AM", "2 AM", "3 AM"]);
  });

  it("places an event on the row its clock shows, not the hours gone since midnight", () => {
    render(
      <CalendarHarness
        view="week"
        timeZone={NEW_YORK}
        date={new Date("2026-03-10T12:00:00Z")}
        events={[
          {
            id: "call",
            title: "Call",
            start: new Date("2026-03-08T13:00:00Z"),
            end: new Date("2026-03-08T14:00:00Z"),
            data: { owner: "a" },
          },
        ]}
      >
        <EventCalendarWeekView dayStartHour={9} dayEndHour={11} />
      </CalendarHarness>,
    );

    // 13:00Z is 9:00 in New York that day: the first row of a grid that starts at 9
    const chip = document.querySelector<HTMLElement>('[data-slot="event-calendar-event"]');
    expect(chip?.closest<HTMLElement>("[style*='top']")?.style.top).toBe("calc(var(--ec-hour-height) * 0)");
  });

  it("moves a timed event by the clock rows it was dragged", () => {
    // midnight on the spring-forward day, dragged four rows down: 4:00, not 5:00
    const moved = computeTimedMove(
      { start: new Date("2026-03-08T05:00:00Z"), end: new Date("2026-03-08T06:00:00Z") },
      0,
      240,
      15,
      NEW_YORK,
    );

    expect(moved.start.getTime()).toBe(new Date("2026-03-08T08:00:00Z").getTime());
    expect(moved.end.getTime() - moved.start.getTime()).toBe(3_600_000);
  });

  it("keeps the length of a slot drawn inside the skipped hour", () => {
    const draft = computeTimedDraft(new Date("2026-03-08T05:00:00Z"), 120, 180, 30, { startMin: 0, endMin: 1440 }, NEW_YORK);

    expect(draft.end.getTime() - draft.start.getTime()).toBe(3_600_000);
  });
});
