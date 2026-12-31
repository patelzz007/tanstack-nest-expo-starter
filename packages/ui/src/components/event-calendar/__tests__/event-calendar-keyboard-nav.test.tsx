import { EventCalendarAgendaView } from "@repo/ui/components/event-calendar/event-calendar-agenda-view";
import { EventCalendarMonthView } from "@repo/ui/components/event-calendar/event-calendar-month-view";
import { EventCalendarWeekView } from "@repo/ui/components/event-calendar/event-calendar-time-grid";
import { act, fireEvent, render } from "@testing-library/react";

import { CalendarHarness, ResizeObserverStub } from "./event-calendar-test-harness";

beforeEach((): void => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});
afterEach((): void => {
  vi.unstubAllGlobals();
});

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`nothing matches ${selector}`);
  }
  return found;
}

function press(target: HTMLElement, key: string, modifiers: { altKey?: boolean; shiftKey?: boolean } = {}): void {
  act((): void => {
    fireEvent.keyDown(target, { key, ...modifiers });
  });
}

const cell = (day: string): HTMLElement => element(`[data-ec-day-key="${day}"]`);

describe("month grid keyboard", () => {
  it("walks days and weeks, pages by month, and leaves other keys alone", () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    const onSlotClick = vi.fn();
    render(
      <CalendarHarness onDateChange={onDateChange} onSlotClick={onSlotClick}>
        <EventCalendarMonthView />
      </CalendarHarness>,
    );

    for (const [key, expected] of [
      ["ArrowRight", "2026-03-19"],
      ["ArrowLeft", "2026-03-17"],
      ["ArrowDown", "2026-03-25"],
      ["ArrowUp", "2026-03-11"],
      ["Home", "2026-03-15"],
      ["End", "2026-03-21"],
    ] satisfies [string, string][]) {
      act((): void => {
        cell("2026-03-18").focus();
      });
      press(cell("2026-03-18"), key);
      expect(document.activeElement).toBe(cell(expected));
    }

    press(cell("2026-03-18"), "q");
    press(cell("2026-03-18"), "Enter");
    press(cell("2026-03-18"), " ");
    expect(onSlotClick).toHaveBeenCalledTimes(2);
    expect(onDateChange).not.toHaveBeenCalled();

    press(cell("2026-03-18"), "PageDown");
    expect(onDateChange).toHaveBeenLastCalledWith(new Date("2026-04-18T00:00:00Z"));
    press(cell("2026-04-18"), "PageUp");
    expect(onDateChange).toHaveBeenLastCalledWith(new Date("2026-03-18T00:00:00Z"));
  });

  it("moves to the neighbouring period from the edges of the grid", () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    render(
      <CalendarHarness onDateChange={onDateChange}>
        <EventCalendarMonthView />
      </CalendarHarness>,
    );

    press(cell("2026-03-01"), "ArrowLeft");
    expect(onDateChange).toHaveBeenLastCalledWith(new Date("2026-02-28T00:00:00Z"));
  });
});

describe("time grid keyboard", () => {
  it("moves between columns and along the day, pages, and picks the slot under the cursor", () => {
    const onSlotClick = vi.fn();
    const onDateChange = vi.fn<(date: Date) => void>();
    render(
      <CalendarHarness view="week" onSlotClick={onSlotClick} onDateChange={onDateChange}>
        <EventCalendarWeekView />
      </CalendarHarness>,
    );
    const column = (): HTMLElement => {
      const active = document.activeElement;
      return active instanceof HTMLElement && active.dataset.slot === "event-calendar-day-column"
        ? active
        : element('[data-slot="event-calendar-day-column"][tabindex="0"]');
    };
    act((): void => {
      column().focus();
    });
    const first = column().dataset.ecColKey;

    press(column(), "ArrowRight");
    expect(column().dataset.ecColKey).not.toBe(first);
    press(column(), "ArrowLeft");
    expect(column().dataset.ecColKey).toBe(first);
    press(column(), "ArrowDown");
    press(column(), "ArrowDown");
    press(column(), "ArrowUp");
    press(column(), "Enter");
    expect(onSlotClick).toHaveBeenLastCalledWith(
      expect.objectContaining({ date: new Date("2026-03-15T07:30:00Z"), allDay: false }),
      expect.anything(),
    );
    press(column(), "q");
    press(column(), "PageDown");
    expect(onDateChange.mock.lastCall?.at(0)?.toISOString().slice(0, 10)).toBe("2026-03-22");
    press(column(), "PageUp");
    expect(onDateChange.mock.lastCall?.at(0)?.toISOString().slice(0, 10)).toBe("2026-03-15");
  });

  it("marks the off days a consumer configures with `true`", () => {
    render(
      <CalendarHarness view="week" offDays>
        <EventCalendarWeekView />
      </CalendarHarness>,
    );

    expect(document.querySelectorAll("[data-off-day], [data-off]").length).toBeGreaterThan(0);
  });
});

describe("agenda keyboard", () => {
  it("ignores keys that do not move through the rows", () => {
    render(
      <CalendarHarness view="agenda">
        <EventCalendarAgendaView />
      </CalendarHarness>,
    );
    const row = element('[data-slot="event-calendar-event"]');
    act((): void => {
      row.focus();
    });

    press(row, "q");

    expect(document.activeElement).toBe(row);
  });
});

describe("a read-only event's keyboard", () => {
  it("leaves unrelated keys to the page", () => {
    render(
      <CalendarHarness view="week">
        <EventCalendarWeekView />
      </CalendarHarness>,
    );
    const chip = element('[data-slot="event-calendar-event"]');

    expect(fireEvent.keyDown(chip, { key: "q", altKey: true })).toBe(true);
  });
});
