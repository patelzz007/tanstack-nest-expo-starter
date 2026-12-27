import {
  EventCalendar,
  useEventCalendarState,
  type EventCalendarInstance,
  type EventCalendarProps,
} from "@repo/ui/components/event-calendar/event-calendar";
import { markChipPress } from "@repo/ui/components/event-calendar/event-calendar-dnd";
import { asHtmlElement, queryHtmlElements } from "@repo/ui/components/event-calendar/event-calendar-lib";
import {
  EVENT_TRACK_WIDTH,
  EventCalendarDaysView,
  EventCalendarDayView,
  EventCalendarTimeGrid,
  EventCalendarWeekView,
  minuteBlockStyle,
  useNow,
  type EventCalendarTimeGridProps,
} from "@repo/ui/components/event-calendar/event-calendar-time-grid";
import type {
  CalendarEvent,
  EventCalendarDragState,
  EventCalendarSegment,
} from "@repo/ui/components/event-calendar/event-calendar-types";
import type { DataObject } from "@repo/ui/lib/types";
import { act, fireEvent, render, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import type { MockInstance } from "vitest";

const at = (iso: string) => new Date(`2026-03-${iso}Z`);

const EVENTS: CalendarEvent[] = [
  { id: "sync", title: "Sync", start: at("18T09:00:00"), end: at("18T10:00:00") },
  { id: "quick", title: "Quick", start: at("18T09:30:00"), end: at("18T09:45:00"), zIndex: 77 },
  { id: "trip", title: "Trip", start: at("17T00:00:00"), end: at("20T00:00:00"), allDay: true },
  { id: "fair", title: "Fair", start: at("17T00:00:00"), end: at("18T00:00:00"), allDay: true },
  { id: "expo", title: "Expo", start: at("17T00:00:00"), end: at("18T00:00:00"), allDay: true },
  {
    id: "demo",
    title: "Demo",
    start: at("20T00:00:00"),
    end: at("21T00:00:00"),
    allDay: true,
    color: "red",
  },
];

/** A week view of March 15-21 2026, with "now" at noon on Wednesday the 18th. */
function setup(props: Partial<EventCalendarProps> = {}, view: ReactNode = <EventCalendarWeekView />) {
  const calendars: EventCalendarInstance<DataObject>[] = [];
  function Host(overrides: Partial<EventCalendarProps>) {
    const options: EventCalendarProps = {
      timeZone: "UTC",
      defaultView: "week",
      defaultDate: at("18T12:00:00"),
      defaultEvents: EVENTS,
      ...props,
      ...overrides,
    };
    const calendar = useEventCalendarState(options);
    calendars.splice(0, 1, calendar);
    return (
      <EventCalendar {...options} calendar={calendar}>
        {view}
      </EventCalendar>
    );
  }
  const result = render(<Host />);
  const calendar = () => {
    const current = calendars.at(0);
    if (!current) throw new Error("the calendar did not render");
    return current;
  };
  return {
    ...result,
    calendar,
    update: (overrides: Partial<EventCalendarProps>) => result.rerender(<Host {...overrides} />),
  };
}

const all = (selector: string) => queryHtmlElements(document.body, selector);
const slot = (name: string) => all(`[data-slot="${name}"]`);
const one = (selector: string) => {
  const found = asHtmlElement(document.querySelector(selector));
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};
const columnOf = (day: number) =>
  one(`[data-slot="event-calendar-day-column"][data-ec-day="${at(`${day}T00:00:00`).getTime()}"]`);
const cellOf = (day: number) =>
  one(`[data-slot="event-calendar-all-day-cell"][data-ec-day="${at(`${day}T00:00:00`).getTime()}"]`);
const headers = () => slot("event-calendar-day-header").map((header) => header.textContent);
const chip = (title: string, root: Element = document.body) => {
  const found = queryHtmlElements(root, '[data-slot="event-calendar-event"]').find((el) => el.textContent?.includes(title));
  if (!found) throw new Error(`no chip for ${title}`);
  return found;
};

function dragOf(
  calendar: EventCalendarInstance<DataObject>,
  id: string,
  overrides: Partial<EventCalendarDragState> = {},
): EventCalendarDragState {
  const occurrence = calendar.api.getOccurrences().find((item) => item.eventId === id);
  if (!occurrence) throw new Error(`no occurrence of ${id}`);
  return {
    kind: "move",
    occurrence,
    proposedStart: occurrence.start,
    proposedEnd: occurrence.end,
    proposedAllDay: occurrence.allDay,
    proposedDayGranular: occurrence.allDay,
    valid: true,
    ...overrides,
  };
}

// each test starts long after the last one's drags and chip presses
let clock = 1e9;

beforeEach(() => {
  clock += 1e9;
  vi.useFakeTimers({
    toFake: ["Date", "setInterval", "clearInterval", "setTimeout", "clearTimeout"],
  });
  vi.setSystemTime(at("18T12:00:00"));
  vi.spyOn(performance, "now").mockImplementation(() => clock);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("time grid layout", () => {
  it("draws the days of each view", () => {
    const week = setup();
    expect(headers()).toEqual(["Sun 15", "Mon 16", "Tue 17", "Wed 18", "Thu 19", "Fri 20", "Sat 21"]);
    expect(one('[data-slot="event-calendar-time-grid"]')).toHaveAttribute("data-view", "week");
    expect(one('[data-slot="event-calendar-time-grid"]').style.getPropertyValue("--ec-hour-height")).toBe("4rem");
    week.unmount();

    const day = setup({ defaultView: "day" }, <EventCalendarDayView />);
    expect(headers()).toEqual(["Wed 18"]);
    day.unmount();

    setup({ defaultView: "days", defaultDayCount: 2 }, <EventCalendarDaysView />);
    expect(headers()).toEqual(["Wed 18", "Thu 19"]);
  });

  it("hides weekends on request, but never every day, and not in the day view", () => {
    const hidden = { viewSettings: { weekends: false } };
    const week = setup(hidden);
    expect(headers()).toEqual(["Mon 16", "Tue 17", "Wed 18", "Thu 19", "Fri 20"]);
    week.unmount();

    const weekend = setup(
      { ...hidden, defaultView: "days", defaultDayCount: 2, defaultDate: at("21T12:00:00") },
      <EventCalendarDaysView />,
    );
    expect(headers()).toEqual(["Sat 21", "Sun 22"]);
    weekend.unmount();

    setup({ ...hidden, defaultView: "day", defaultDate: at("21T12:00:00") }, <EventCalendarDayView />);
    expect(headers()).toEqual(["Sat 21"]);
  });

  it("marks today and applies consumer day headers and classes", () => {
    setup({
      todayClassName: "is-now",
      dayClassName: (day) => (day.getUTCDate() === 19 ? "is-special" : undefined),
      renderDayHeader: ({ day, isToday }) => (isToday ? "Today" : day.getUTCDate() === 19 ? "Next" : null),
    });

    expect(headers().slice(2, 5)).toEqual(["Tue 17", "Today", "Next"]);
    expect(columnOf(18)).toHaveClass("is-now");
    expect(columnOf(18)).toHaveAttribute("data-today", "true");
    expect(columnOf(19)).toHaveClass("is-special");
    expect(cellOf(19)).toHaveClass("is-special");
  });

  it("shades off days with the configured marker", () => {
    const off = setup({ offDays: true });
    expect(columnOf(15)).toHaveClass("bg-muted/25");
    expect(cellOf(15)).toHaveAttribute("data-off", "true");
    expect(columnOf(18)).not.toHaveAttribute("data-off");
    off.unmount();

    const custom = setup({ offDays: { weekendDays: [3], className: "closed" } });
    expect(columnOf(18)).toHaveClass("closed");
    expect(cellOf(18)).toHaveClass("closed");
    custom.unmount();

    // Switched on from the view menu while the config itself says nothing.
    const menu = setup({ viewSettings: { offDays: true } });
    expect(columnOf(15)).toHaveClass("bg-muted/25");
    menu.unmount();

    const disabled = setup({ offDays: false, viewSettings: { offDays: true } });
    expect(columnOf(15)).toHaveClass("bg-muted/25");
    disabled.unmount();

    setup({ offDays: true, viewSettings: { offDays: false } });
    expect(columnOf(15)).not.toHaveAttribute("data-off");
  });

  it("labels the gutter per interval, leaving the first slot to the consumer", () => {
    const labels = () => slot("event-calendar-time-gutter").flatMap((el) => [...el.children].map((c) => c.textContent));

    const hourly = setup({ dayStartHour: 8, dayEndHour: 11 });
    expect(labels()).toEqual(["", "9 AM", "10 AM"]);
    hourly.unmount();

    const half = setup({ dayStartHour: 8, dayEndHour: 9 }, <EventCalendarWeekView interval={30} />);
    expect(labels()).toEqual(["", "8:30 AM"]);
    half.unmount();

    setup({
      dayStartHour: 8,
      dayEndHour: 10,
      renderTimeGutterSlot: ({ hour, minute }) => (hour === 8 ? `start ${minute}` : undefined),
    });
    expect(labels()).toEqual(["start 0", "9 AM"]);
  });

  it("labels each hour once when the clocks change on the first day shown", () => {
    // the week of November 1st starts on the day New York repeats 1:00
    setup({ timeZone: "America/New_York", defaultDate: new Date("2026-11-04T12:00:00Z"), dayStartHour: 0, dayEndHour: 4 });

    const gutter = slot("event-calendar-time-gutter").flatMap((el) => [...el.children].map((c) => c.textContent));
    expect(gutter).toEqual(["", "1 AM", "2 AM", "3 AM"]);
  });

  it("clamps the interval and accepts hour bounds as props", () => {
    setup({}, <EventCalendarWeekView interval={1000} dayStartHour={8} dayEndHour={16} />);

    expect(slot("event-calendar-time-gutter").at(0)?.children).toHaveLength(2);
    expect(columnOf(18)).toHaveAttribute("data-ec-bounds-start", "480");
    expect(columnOf(18)).toHaveAttribute("data-ec-bounds-end", "960");
  });

  it("can leave the all-day row out and let the page scroll", () => {
    setup({ scrollMode: "page" }, <EventCalendarWeekView showAllDay={false} />);

    expect(slot("event-calendar-all-day-section")).toHaveLength(0);
    expect(slot("scroll-area-viewport")).toHaveLength(0);
  });

  it("renders on the server without reading the clock into the markup", () => {
    const html = renderToString(
      <EventCalendar timeZone="UTC" defaultView="week">
        <EventCalendarWeekView />
      </EventCalendar>,
    );

    expect(html).toContain("event-calendar-time-gutter");
    expect(html).not.toContain("event-calendar-day-header");
    expect(html).not.toContain("event-calendar-now-indicator");
  });
});

describe("time grid scrolling", () => {
  const tops = (scrollTo: MockInstance<Element["scrollTo"]>) => scrollTo.mock.calls.map((call) => JSON.stringify(call.at(0)));

  it("opens at the configured hour and follows api.scrollToTime", () => {
    const scrollTo = vi.spyOn(Element.prototype, "scrollTo");
    const { calendar, unmount } = setup({ scrollToHour: 2, dayStartHour: 1 });

    calendar().api.scrollToTime(120);
    calendar().api.scrollToTime(at("18T03:30:00"));
    calendar().api.scrollToTime(0);

    // jsdom rows measure zero, so a slot counts as 64px per hour.
    expect(tops(scrollTo)).toEqual(['{"top":52}', '{"top":52}', '{"top":148}', '{"top":0}']);
    unmount();
    scrollTo.mockClear();
    calendar().api.scrollToTime(120);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("measures the rendered slot height", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 10, 120));
    const scrollTo = vi.spyOn(Element.prototype, "scrollTo");

    setup({ scrollToHour: 2 });

    expect(tops(scrollTo)).toEqual(['{"top":228}']);
  });

  it("mirrors a native scrollbar width onto the header rows", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(115);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(100);

    setup({ scrollbars: "native" });

    expect(one("[data-ec-native-scroll]")).toBeInTheDocument();
    expect(one('[data-slot="event-calendar-time-grid"]').style.getPropertyValue("--ec-scrollbar-w")).toBe("15px");
  });

  it("wires nothing when a custom render drops the scroller", () => {
    const scrollTo = vi.spyOn(Element.prototype, "scrollTo");

    setup({}, <EventCalendarTimeGrid view="week" render={() => <section data-testid="empty" />} />);

    expect(one('[data-testid="empty"]')).toBeEmptyDOMElement();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("passes DOM props and classes through", () => {
    const props: Omit<EventCalendarTimeGridProps, "view"> = { id: "grid", className: "mine" };

    setup({ classNames: { timeGrid: "theirs" } }, <EventCalendarWeekView {...props} />);

    expect(one("#grid")).toHaveClass("mine", "theirs");
  });
});

describe("all-day row", () => {
  const bars = () =>
    [...queryHtmlElements(one('[data-slot="event-calendar-all-day-bar-overlay"]'), ":scope > div")].map((bar) => [
      bar.textContent,
      bar.style.gridColumn,
      bar.style.gridRow,
    ]);

  it("merges consecutive days into one bar and stacks overlaps into lanes", () => {
    setup();

    expect(bars()).toEqual([
      [expect.stringContaining("Trip"), "3 / span 3", "1"],
      [expect.stringContaining("Expo"), "3 / span 1", "2"],
      [expect.stringContaining("Fair"), "3 / span 1", "3"],
      [expect.stringContaining("Demo"), "6 / span 1", "1"],
    ]);
  });

  it("repaints on an edit and keeps its bars otherwise", () => {
    const { calendar } = setup();
    const before = chip("Trip");

    act(() => calendar().api.selectEvent("nothing"));
    expect(chip("Trip")).toBe(before);
    act(() => calendar().api.updateEvent("trip", { title: "Retreat" }));

    expect(chip("Retreat")).toBeInTheDocument();
  });

  it("draws no overlay without bars", () => {
    setup({ defaultEvents: [] });

    expect(slot("event-calendar-all-day-bar-overlay")).toHaveLength(0);
    expect(slot("event-calendar-all-day-cell")).toHaveLength(7);
  });

  it("hands the all-day segments to a custom section, stably", () => {
    const seen: EventCalendarSegment[][] = [];
    const { calendar } = setup({
      renderAllDaySection: ({ segments }) => {
        seen.push(segments);
        return <p>{segments.map((segment) => segment.occurrence.event.title).join()}</p>;
      },
    });
    const text = () => one('[data-slot="event-calendar-all-day-section"]').textContent;
    expect(text()).toBe("Trip,Expo,Fair,Trip,Trip,Demo");

    const first = seen.at(-1);
    act(() => calendar().api.selectEvent("nothing"));
    expect(seen.at(-1)).toBe(first);
    act(() => calendar().api.updateEvent("demo", { title: "Show" }));
    expect(text()).toContain("Show");
    act(() => calendar().api.removeEvent("demo"));
    expect(text()).not.toContain("Show");
    act(() => calendar().api.setEvents([]));
    expect(text()).toBe("");
  });

  it("ghosts a day-granular move in the lane of the dragged bar", () => {
    const { calendar } = setup();
    const show = (drag: EventCalendarDragState | null) => act(() => calendar().internals.setDrag(drag));
    const ghost = () => slot("event-calendar-drag-ghost").at(0);

    show(
      dragOf(calendar(), "fair", {
        proposedStart: at("19T00:00:00"),
        proposedEnd: at("21T00:00:00"),
      }),
    );
    expect(ghost()?.parentElement?.style.gridColumn).toBe("5 / span 2");
    expect(ghost()?.parentElement?.style.gridRow).toBe("3");
    expect(ghost()).toHaveAttribute("data-kind", "move");
    expect(ghost()).toBeEmptyDOMElement();
    expect(ghost()?.style.getPropertyValue("--ec-event-color")).toBe("var(--color-primary)");
    expect(cellOf(19)).toHaveAttribute("data-drop-target", "valid");
    expect(cellOf(18)).not.toHaveAttribute("data-drop-target");

    show(
      dragOf(calendar(), "fair", {
        proposedStart: at("19T00:00:00"),
        proposedEnd: at("21T00:00:00"),
      }),
    );
    expect(ghost()).not.toHaveAttribute("data-drop-invalid");
    show(
      dragOf(calendar(), "demo", {
        proposedStart: at("19T00:00:00"),
        proposedEnd: at("20T00:00:00"),
        valid: false,
      }),
    );
    expect(ghost()).toHaveAttribute("data-drop-invalid", "true");
    expect(ghost()?.style.getPropertyValue("--ec-event-color")).toBe("red");
    expect(cellOf(19)).toHaveAttribute("data-drop-target", "invalid");

    // A proposal outside the visible days, and a minute-precise one, have none.
    show(
      dragOf(calendar(), "demo", {
        proposedStart: at("25T00:00:00"),
        proposedEnd: at("26T00:00:00"),
      }),
    );
    expect(ghost()).toBeUndefined();
    show(
      dragOf(calendar(), "demo", {
        proposedStart: at("01T00:00:00"),
        proposedEnd: at("02T00:00:00"),
      }),
    );
    expect(ghost()).toBeUndefined();
    show(dragOf(calendar(), "sync"));
    expect(cellOf(18)).not.toHaveAttribute("data-drop-target");
    show(null);
    expect(ghost()).toBeUndefined();
  });

  it("adds a lane for a ghost that has no bar there yet", () => {
    const { calendar } = setup({ defaultEvents: EVENTS.slice(0, 1) });

    act(() => calendar().internals.setDrag(dragOf(calendar(), "sync", { proposedDayGranular: true, proposedAllDay: true })));

    expect(slot("event-calendar-drag-ghost").at(0)?.parentElement?.style.gridRow).toBe("1");
  });

  it.each([true, false])("previews a resize as the stretched chip (valid: %s)", (valid) => {
    const { calendar } = setup();

    act(() =>
      calendar().internals.setDrag(dragOf(calendar(), "trip", { kind: "resize-end", proposedEnd: at("28T00:00:00"), valid })),
    );

    const ghost = one('[data-slot="event-calendar-drag-ghost"]');
    expect(ghost).toHaveAttribute("data-kind", "resize-end");
    expect(chip("Trip", ghost)).toHaveAttribute("data-preview", "true");
  });

  it("marks an invalid move ghost", () => {
    const { calendar } = setup();

    act(() => calendar().internals.setDrag(dragOf(calendar(), "trip", { valid: false })));

    expect(one('[data-slot="event-calendar-drag-ghost"]')).toHaveClass("bg-destructive/10");
  });

  it("labels an all-day selection once, on its first cell", () => {
    const { calendar } = setup();
    const draft = (start: string, end: string, allDay = true) =>
      act(() => calendar().internals.setSlotDraft({ start: at(start), end: at(end), allDay, view: "week" }));
    const labelled = () => slot("event-calendar-all-day-cell").filter((cell) => cell.textContent !== "");

    draft("16T00:00:00", "18T00:00:00");
    expect(labelled()).toEqual([cellOf(16)]);
    expect(cellOf(16)).toHaveClass("rounded-s-sm");
    expect(cellOf(16)).not.toHaveClass("rounded-e-sm");
    expect(cellOf(17)).toHaveClass("rounded-e-sm", "border-y");
    expect(cellOf(18)).not.toHaveClass("border-y");

    draft("16T00:00:00", "18T00:00:00");
    draft("16T00:00:00", "19T00:00:00");
    expect(cellOf(18)).toHaveClass("rounded-e-sm");
    // Starting before the visible week leaves no first cell to label.
    draft("01T00:00:00", "17T00:00:00");
    expect(labelled()).toEqual([]);
    draft("16T09:00:00", "16T10:00:00", false);
    expect(cellOf(16)).not.toHaveClass("border-y");
  });

  it("reports clicks on the bare cell only, never right after a drag or a chip press", () => {
    const onSlotClick = vi.fn<NonNullable<EventCalendarProps["onSlotClick"]>>();
    const { calendar } = setup({ onSlotClick });

    fireEvent.click(cellOf(16));
    expect(onSlotClick).toHaveBeenLastCalledWith({ date: expect.any(Date), allDay: true, view: "week" }, expect.anything());
    onSlotClick.mockClear();
    const child = document.createElement("span");
    cellOf(16).append(child);
    fireEvent.click(child);
    fireEvent.pointerDown(child, { button: 0, pointerId: 1 });

    markChipPress();
    fireEvent.click(cellOf(16));
    expect(onSlotClick).not.toHaveBeenCalled();

    clock += 1000;
    fireEvent.pointerDown(cellOf(16), { button: 0, pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 50, clientY: 0 });
    expect(calendar().getState().slotDraft).toMatchObject({ allDay: true });
    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.click(cellOf(16));
    expect(onSlotClick).not.toHaveBeenCalled();
  });
});

describe("day columns", () => {
  const blocks = (day: number) =>
    queryHtmlElements(columnOf(day), ":scope > div.absolute").map((block) => ({
      text: block.textContent,
      style: block.style,
    }));

  it("places timed events side by side by minute", () => {
    setup();

    const [sync, quick] = blocks(18);
    expect(sync?.style.top).toBe("calc(var(--ec-hour-height) * 9)");
    expect(sync?.style.height).toBe("calc(var(--ec-hour-height) * 1)");
    expect(sync?.style.width).toBe(`calc(${EVENT_TRACK_WIDTH} * 0.5)`);
    expect(sync?.style.getPropertyValue("--ec-z")).toBe("10");
    expect(quick?.style.left).toBe(`calc(${EVENT_TRACK_WIDTH} * 0.5)`);
    expect(quick?.style.getPropertyValue("--ec-z")).toBe("77");
    expect(chip("Quick")).toHaveClass("leading-4", "ring-1");
    expect(chip("Sync")).toHaveClass("flex-col");
  });

  it("gives a positioned block at least a quarter hour", () => {
    expect(minuteBlockStyle(60, 65, 0)).toEqual({
      top: "calc(var(--ec-hour-height) * 1)",
      height: "calc(var(--ec-hour-height) * 0.25)",
    });
  });

  it("repacks what the hour bounds leave visible", () => {
    const early = (id: string, start: string, end: string): CalendarEvent => ({
      id,
      title: id,
      start: at(`18T${start}:00`),
      end: at(`18T${end}:00`),
    });
    setup({
      dayStartHour: 8,
      dayEndHour: 18,
      defaultEvents: [early("dawn", "05:00", "06:00"), early("spill", "07:00", "09:00"), early("dusk", "19:00", "20:00")],
    });

    const visible = blocks(18);
    expect(visible.map((block) => block.text)).toEqual([expect.stringContaining("spill")]);
    expect(visible.at(0)?.style.width).toBe(`calc(${EVENT_TRACK_WIDTH} * 1)`);
    expect(visible.at(0)?.style.top).toBe("calc(var(--ec-hour-height) * 0)");
  });

  it("renders a consumer background with the column bounds", () => {
    setup({
      dayStartHour: 8,
      renderDayColumnBackground: ({ boundsStartMin, boundsEndMin, totalMinutes }) =>
        `${boundsStartMin}-${boundsEndMin}/${totalMinutes}`,
    });

    expect(columnOf(18)).toHaveTextContent("480-1440/1440");
  });

  it("turns a click on bare column into a snapped slot inside the bounds", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 100, 1440));
    const onSlotClick = vi.fn<NonNullable<EventCalendarProps["onSlotClick"]>>();
    setup({ onSlotClick });
    const clicked = (clientY: number) => {
      onSlotClick.mockClear();
      fireEvent.click(columnOf(16), { clientY });
      const info = onSlotClick.mock.calls.map(([slotInfo]) => slotInfo).at(0);
      return info ? [info.date.toISOString().slice(11, 16), info.end?.toISOString().slice(11, 16)] : undefined;
    };

    expect(clicked(100 + 9 * 60 + 8)).toEqual(["09:15", "09:45"]);
    expect(clicked(0)).toEqual(["00:00", "00:30"]);
    expect(clicked(5000)).toEqual(["23:30", "00:00"]);
    markChipPress();
    expect(clicked(700)).toBeUndefined();
  });

  it("ignores clicks on its contents and right after a drag", () => {
    const onSlotClick = vi.fn();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 1440));
    const { calendar } = setup({ onSlotClick });
    const block = columnOf(18).querySelector(":scope > div.absolute");
    if (!block) throw new Error("no block");

    fireEvent.click(block);
    fireEvent.pointerDown(block, { button: 0, pointerId: 1 });
    clock += 1000;
    fireEvent.pointerDown(columnOf(16), { button: 0, pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 0, clientY: 50 });
    expect(calendar().getState().slotDraft).toMatchObject({ allDay: false });
    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.click(columnOf(16));

    expect(onSlotClick).not.toHaveBeenCalled();
  });

  it("accepts a bare click without a listener", () => {
    const { calendar } = setup();

    fireEvent.click(columnOf(16));
    fireEvent.click(cellOf(16));

    expect(calendar().getState().slotDraft).toBeNull();
  });

  it("ghosts a move as a placeholder over the minutes it would take", () => {
    const { calendar } = setup({ dayStartHour: 8, dayEndHour: 18 });
    const show = (start: string, end: string, overrides: Partial<EventCalendarDragState> = {}) =>
      act(() =>
        calendar().internals.setDrag(
          dragOf(calendar(), "sync", {
            proposedStart: at(start),
            proposedEnd: at(end),
            ...overrides,
          }),
        ),
      );
    const ghost = (day: number) => asHtmlElement(columnOf(day).querySelector('[data-slot="event-calendar-drag-ghost"]'));

    show("19T10:00:00", "19T11:00:00");
    expect(ghost(19)?.style.top).toBe("calc(var(--ec-hour-height) * 2)");
    expect(ghost(19)).toBeEmptyDOMElement();
    expect(ghost(18)).toBeNull();
    const first = ghost(19);
    show("19T10:00:00", "19T11:00:00");
    expect(ghost(19)).toBe(first);
    show("19T10:00:00", "19T11:00:00", { valid: false });
    expect(ghost(19)).toHaveClass("bg-destructive/10");

    // Across midnight: each column shows its own clipped part.
    show("18T10:00:00", "20T10:00:00");
    expect(ghost(19)?.style.height).toBe("calc(var(--ec-hour-height) * 10)");
    expect(ghost(20)?.style.height).toBe("calc(var(--ec-hour-height) * 2)");
    // Entirely before the first visible hour.
    show("19T05:00:00", "19T06:00:00");
    expect(ghost(19)).toBeNull();
  });

  it.each([
    ["09:30", true, "leading-4"],
    ["11:00", true, "flex-col"],
    ["11:00", false, "opacity-60"],
  ])("previews a resize to %s as the chip itself (valid: %s)", (end, valid, expected) => {
    const { calendar } = setup();

    act(() =>
      calendar().internals.setDrag(dragOf(calendar(), "sync", { kind: "resize-end", proposedEnd: at(`18T${end}:00`), valid })),
    );

    const ghost = one('[data-slot="event-calendar-drag-ghost"]');
    expect(chip("Sync", ghost)).toHaveClass(expected);
  });

  it("boxes a drag-create draft and prints the range being picked", () => {
    const { calendar } = setup();
    const draft = (start: string, end: string, allDay = false) =>
      act(() => calendar().internals.setSlotDraft({ start: at(start), end: at(end), allDay, view: "week" }));
    const boxes = () => slot("event-calendar-slot-draft");

    draft("16T09:00:00", "16T10:00:00");
    expect(boxes()).toHaveLength(1);
    expect(boxes().at(0)).toHaveTextContent("9:00 AM - 10:00 AM");
    draft("16T09:00:00", "16T10:00:00");
    draft("16T09:00:00", "16T11:00:00");
    expect(boxes().at(0)).toHaveTextContent("9:00 AM - 11:00 AM");
    draft("16T00:00:00", "17T00:00:00", true);
    expect(boxes()).toHaveLength(0);
    act(() => calendar().internals.setSlotDraft(null));
    expect(boxes()).toHaveLength(0);
  });
});

describe("now indicator", () => {
  const indicator = () => slot("event-calendar-now-indicator").at(0);

  it("sits on today at the current minute and ticks forward", () => {
    setup();
    expect(indicator()?.style.top).toBe("calc(var(--ec-hour-height) * 12)");

    act(() => vi.advanceTimersByTime(30 * 60_000));
    expect(indicator()?.style.top).toBe("calc(var(--ec-hour-height) * 12.5)");

    vi.setSystemTime(at("18T15:00:00"));
    act(() => {
      fireEvent.focus(window);
    });
    expect(indicator()?.style.top).toBe("calc(var(--ec-hour-height) * 15)");
    vi.setSystemTime(at("18T16:00:00"));
    act(() => {
      fireEvent(document, new Event("visibilitychange"));
    });
    expect(indicator()?.style.top).toBe("calc(var(--ec-hour-height) * 16)");
  });

  it.each([
    ["another week is shown", { defaultDate: at("01T12:00:00") }],
    ["the grid starts later", { dayStartHour: 14 }],
    ["the grid ends earlier", { dayEndHour: 11 }],
    ["it is switched off", { nowIndicator: false }],
  ])("is absent when %s", (_name, props) => {
    setup(props);

    expect(indicator()).toBeUndefined();
  });

  it("can be drawn by the consumer", () => {
    setup({
      renderNowIndicator: ({ time }) => `at ${time.getUTCHours()}`,
      nowIndicatorInterval: 1000,
    });

    expect(one('[data-slot="event-calendar-time-grid"]')).toHaveTextContent("at 12");
  });
});

describe("useNow", () => {
  it("refreshes on its interval and when the tab comes back, until unmounted", () => {
    const { result, unmount } = renderHook(() => useNow());
    const hour = () => result.current.getUTCHours();
    expect(hour()).toBe(12);

    vi.setSystemTime(at("18T13:00:00"));
    act(() => vi.advanceTimersByTime(30_000));
    expect(hour()).toBe(13);
    vi.setSystemTime(at("18T14:00:00"));
    act(() => {
      fireEvent.focus(window);
    });
    expect(hour()).toBe(14);
    vi.setSystemTime(at("18T15:00:00"));
    act(() => {
      fireEvent(document, new Event("visibilitychange"));
    });
    expect(hour()).toBe(15);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
