import {
  EventCalendar,
  useEventCalendarSelector,
  useEventCalendarState,
  type EventCalendarInstance,
  type EventCalendarProps,
} from "@repo/ui/components/event-calendar/event-calendar";
import {
  cancelActiveEventCalendarGestures,
  EVENT_CALENDAR_ACTIVATION,
  markChipPress,
  useEventCalendarGestures,
  wasRecentChipPress,
  wasRecentDrag,
} from "@repo/ui/components/event-calendar/event-calendar-dnd";
import { asHtmlElement } from "@repo/ui/components/event-calendar/event-calendar-lib";
import { segmentOccurrence } from "@repo/ui/components/event-calendar/event-calendar-lib";
import type { CalendarEvent, EventCalendarSegment } from "@repo/ui/components/event-calendar/event-calendar-types";
import type { DataObject } from "@repo/ui/lib/types";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createPortal } from "react-dom";

// "Today" must not depend on the day the suite runs. Only Date is faked, so timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const at = (iso: string) => new Date(`2026-03-${iso}Z`);
const short = (date: Date) => date.toISOString().slice(8, 16);

const EVENTS: CalendarEvent[] = [
  { id: "sync", title: "Sync", start: at("18T09:00:00"), end: at("18T10:00:00") },
  { id: "trip", title: "Trip", start: at("17T00:00:00"), end: at("19T00:00:00"), allDay: true },
  { id: "night", title: "Night", start: at("17T23:00:00"), end: at("18T01:00:00") },
  // Timed, but longer than a day, so it renders as a bar.
  { id: "hack", title: "Hack", start: at("17T10:00:00"), end: at("18T14:00:00") },
  { id: "camp", title: "Camp", start: at("17T10:00:00"), end: at("19T00:00:00") },
  {
    id: "locked",
    title: "Locked",
    start: at("18T11:00:00"),
    end: at("18T12:00:00"),
    readOnly: true,
  },
  {
    id: "pinned",
    title: "Pinned",
    start: at("18T13:00:00"),
    end: at("18T14:00:00"),
    draggable: false,
    resizable: false,
  },
  {
    id: "room",
    title: "Room",
    start: at("18T15:00:00"),
    end: at("18T16:00:00"),
    resourceId: "blue",
  },
  {
    id: "desk",
    title: "Desk",
    start: at("19T16:00:00"),
    end: at("19T17:00:00"),
    resourceId: "red",
  },
];

/** The harness draws three days: 17th, 18th and 19th, 100px wide from x = 100. */
const DAYS = [17, 18, 19];
const x = (day: number) => 100 + (day - 17) * 100 + 50;
/** Time columns start at y = 100 and are one pixel per minute. */
const y = (hours: number, minutes = 0) => 100 + hours * 60 + minutes;
const ALL_DAY_Y = 75;

interface SurfaceProps {
  /** 'grid' has time columns and an all-day row; 'month' has day cells only. */
  layout: "grid" | "month";
  /** Chips rendered outside the calendar DOM, as a "+N more" popover does. */
  portal?: boolean;
  /** When each of the drawn days starts; March of the same number in UTC by default. */
  startOf?: (day: number) => Date;
}

function Chips({ calendar }: { calendar: EventCalendarInstance<DataObject> }) {
  const gestures = useEventCalendarGestures();
  // re-render after a commit, so the handles carry the stored timing
  useEventCalendarSelector((state) => state.events);
  const range = calendar.getState().visibleRange;
  return calendar.api.getOccurrences().map((occurrence) =>
    segmentOccurrence(occurrence, range, "UTC").map((segment) => {
      const name = `${occurrence.event.id} ${segment.day.getUTCDate()}`;
      return (
        <div key={name} data-slot="event-calendar-event">
          <button type="button" onPointerDown={(e) => gestures.beginMove(e, segment)}>
            {name}
          </button>
          <button type="button" onPointerDown={(e) => gestures.beginResize(e, segment, "start")}>
            start of {name}
          </button>
          <button type="button" onPointerDown={(e) => gestures.beginResize(e, segment, "end")}>
            end of {name}
          </button>
          <output>{`${gestures.canDrag(segment)} ${gestures.canResize(segment)}`}</output>
        </div>
      );
    }),
  );
}

function Surface({
  calendar,
  layout,
  portal,
  startOf = (day) => at(`${day}T00:00:00`),
}: SurfaceProps & { calendar: EventCalendarInstance<DataObject> }) {
  const gestures = useEventCalendarGestures();
  const dayMs = (day: number) => startOf(day).getTime();
  const chips = <Chips calendar={calendar} />;
  return (
    <div data-slot={layout === "grid" ? "event-calendar-time-grid" : "event-calendar-month-view"}>
      {DAYS.map((day) => (
        <div
          key={day}
          data-testid={`cell ${day}`}
          data-ec-day={dayMs(day)}
          data-rect={`${x(day) - 50},50,100,50`}
          onPointerDown={(e) => gestures.beginCreate(e, at(`${day}T00:00:00`), layout === "grid")}
        />
      ))}
      {layout === "grid" && (
        <div data-slot="scroll-area-viewport" data-testid="viewport" data-rect="0,100,500,400">
          {DAYS.map((day) => (
            <div
              key={day}
              data-testid={`column ${day}`}
              data-ec-day={dayMs(day)}
              data-ec-bounds-start={0}
              data-ec-bounds-end={1440}
              data-ec-resource={day === 19 ? "red" : undefined}
              data-rect={`${x(day) - 50},100,100,1440`}
              onPointerDown={(e) => gestures.beginCreate(e, at(`${day}T00:00:00`), false)}
            />
          ))}
        </div>
      )}
      <svg data-testid="svg" onPointerDown={(e) => gestures.beginCreate(e, at("18T00:00:00"), false)} />
      {portal ? createPortal(chips, document.body) : chips}
    </div>
  );
}

function setup(props: Partial<EventCalendarProps> = {}, surface: SurfaceProps = { layout: "grid" }) {
  const onEventUpdate = vi.fn<NonNullable<EventCalendarProps["onEventUpdate"]>>();
  const calendars: EventCalendarInstance<DataObject>[] = [];
  function Host() {
    const calendar = useEventCalendarState({
      timeZone: "UTC",
      defaultView: "week",
      defaultDate: at("18T12:00:00"),
      defaultEvents: EVENTS,
      onEventUpdate,
      ...props,
    });
    calendars.splice(0, 1, calendar);
    return (
      <EventCalendar calendar={calendar} classNames={props.classNames}>
        <Surface calendar={calendar} {...surface} />
      </EventCalendar>
    );
  }
  const view = render(<Host />);
  const calendar = () => {
    const current = calendars.at(0);
    if (!current) throw new Error("the calendar did not render");
    return current;
  };
  return { ...view, onEventUpdate, calendar };
}

const button = (name: string) => screen.getByRole("button", { name });

interface PointerOptions {
  pointerId?: number;
  pointerType?: string;
  button?: number;
}

const init = (clientX: number, clientY: number, options: PointerOptions = {}) => ({
  clientX,
  clientY,
  pointerId: 1,
  pointerType: "mouse",
  button: 0,
  ...options,
});
const down = (el: Element, px: number, py: number, options?: PointerOptions) => fireEvent.pointerDown(el, init(px, py, options));
const move = (px: number, py: number, options?: PointerOptions) => fireEvent.pointerMove(window, init(px, py, options));
const up = (px = 0, py = 0, options?: PointerOptions) => fireEvent.pointerUp(window, init(px, py, options));
const drag = (el: Element, from: [number, number], to: [number, number]) => {
  down(el, ...from);
  move(...to);
  up(...to);
};

/** What the last commit proposed, in "day'T'hh:mm" form. */
function committed(onEventUpdate: ReturnType<typeof setup>["onEventUpdate"]) {
  const update = onEventUpdate.mock.lastCall?.at(0);
  if (!update) return null;
  return {
    start: short(update.start),
    end: short(update.end),
    allDay: update.allDay,
    source: update.source,
    resourceId: update.resourceId,
  };
}

const slot = (name: string) => asHtmlElement(document.querySelector(`[data-slot="${name}"]`));

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [left = 0, top = 0, width = 40, height = 20] = (this.getAttribute("data-rect") ?? "")
      .split(",")
      .filter(Boolean)
      .map(Number);
    return new DOMRect(left, top, width, height);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("moving a timed event", () => {
  it("starts past the activation distance, carries a clone and commits the drop", () => {
    const { onEventUpdate, calendar } = setup();

    down(button("sync 18"), x(18), y(9, 30));
    move(x(18) + 1, y(9, 31));
    expect(calendar().getState().drag).toBeNull();

    move(x(18), y(10, 30));
    expect(calendar().getState().drag).toMatchObject({ kind: "move", valid: true });
    expect(document.body).toHaveClass("ec-dragging");
    expect(document.body.style.cursor).toBe("grabbing");
    const carry = slot("event-calendar-drag-carry");
    expect(carry).toHaveAttribute("aria-hidden", "true");
    expect(carry).toHaveTextContent("sync 18");
    expect(carry?.style.transform).toContain("translate3d");

    // A repeat of the same proposal is not applied again.
    const applied = calendar().getState().drag;
    move(x(18), y(10, 31));
    expect(calendar().getState().drag).toBe(applied);

    up(x(18), y(10, 30));
    expect(committed(onEventUpdate)).toEqual({
      start: "18T10:00",
      end: "18T11:00",
      allDay: false,
      source: "drag",
      resourceId: undefined,
    });
    expect(slot("event-calendar-drag-carry")).toBeNull();
    expect(document.body).not.toHaveClass("ec-dragging");
    expect(document.body.style.cursor).toBe("");
    expect(slot("event-calendar-announcer")).toHaveTextContent("Sync, 10:00 AM - 11:00 AM");
    expect(wasRecentDrag()).toBe(true);
  });

  it("clones the grabbed element itself when it is not inside a chip", () => {
    function Bare() {
      const calendar = useEventCalendarState({
        timeZone: "UTC",
        defaultView: "week",
        defaultDate: at("18T12:00:00"),
        defaultEvents: EVENTS,
      });
      const occurrence = calendar.api.getOccurrences().at(0);
      const segment = occurrence && segmentOccurrence(occurrence, calendar.getState().visibleRange, "UTC").at(0);
      return <EventCalendar calendar={calendar}>{segment && <Handle segment={segment} />}</EventCalendar>;
    }
    function Handle({ segment }: { segment: EventCalendarSegment<DataObject> }) {
      const gestures = useEventCalendarGestures();
      return (
        <button type="button" onPointerDown={(e) => gestures.beginMove(e, segment)}>
          bare
        </button>
      );
    }
    render(<Bare />);

    down(button("bare"), 0, 0);
    move(10, 10);

    expect(slot("event-calendar-drag-carry")?.firstElementChild?.tagName).toBe("BUTTON");
  });

  it("takes the column under the pointer, clamping to the outermost ones", () => {
    const { onEventUpdate } = setup();

    drag(button("sync 18"), [x(18), y(9)], [5000, y(9)]);

    expect(committed(onEventUpdate)).toMatchObject({ start: "19T09:00", resourceId: "red" });
    drag(button("night 17"), [x(17), y(23)], [-50, y(1)]);
    expect(committed(onEventUpdate)).toMatchObject({ start: "17T01:00", end: "17T03:00" });
  });

  it("keeps the grabbed tail of a cross-midnight event under the pointer", () => {
    const { onEventUpdate } = setup();

    // The second day's chip runs 00:00-01:00; grab its middle, move two hours down.
    drag(button("night 18"), [x(18), y(0, 30)], [x(18), y(2, 30)]);

    expect(committed(onEventUpdate)).toMatchObject({ start: "18T01:00", end: "18T03:00" });
  });

  it("turns into an all-day event when dropped on the all-day row", () => {
    const { onEventUpdate } = setup();

    drag(button("sync 18"), [x(18), y(9)], [x(19), ALL_DAY_Y]);

    expect(committed(onEventUpdate)).toMatchObject({
      start: "19T00:00",
      end: "20T00:00",
      allDay: true,
    });
  });

  it("commits nothing for a drop back where it started, or a press that never moved", () => {
    const { onEventUpdate, calendar } = setup();

    down(button("room 18"), x(18), y(15));
    move(x(18), y(16));
    move(x(18), y(15));
    up(x(18), y(15));
    down(button("sync 18"), x(18), y(9));
    up(x(18), y(9));
    // The 19th is the column of this event's own resource.
    down(button("desk 19"), x(19), y(16));
    move(x(19), y(17));
    move(x(19), y(16));
    up(x(19), y(16));

    expect(onEventUpdate).not.toHaveBeenCalled();
    expect(calendar().getState().drag).toBeNull();
  });

  it("announces what was stored, and stays silent when the commit is vetoed", () => {
    const { onEventUpdate } = setup();
    onEventUpdate.mockReturnValueOnce(false);

    drag(button("sync 18"), [x(18), y(9)], [x(18), y(10)]);

    expect(onEventUpdate).toHaveBeenCalledOnce();
    expect(slot("event-calendar-announcer")).toHaveTextContent("");
  });

  it("ignores every other pointer", () => {
    const { onEventUpdate, calendar } = setup();

    down(button("sync 18"), x(18), y(9));
    move(x(18), y(12), { pointerId: 2 });
    expect(calendar().getState().drag).toBeNull();
    move(x(18), y(10));
    up(x(18), y(10), { pointerId: 2 });
    fireEvent.pointerCancel(window, { pointerId: 2 });

    expect(calendar().getState().drag).not.toBeNull();
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(window, { key: "Escape" })],
    ["a lost focus", () => fireEvent.blur(window)],
    ["a cancelled pointer", () => fireEvent.pointerCancel(window, { pointerId: 1 })],
    ["the calendar-level cancel", () => act(() => cancelActiveEventCalendarGestures())],
  ])("reverts on %s", (_name, abort) => {
    const { onEventUpdate, calendar } = setup();
    down(button("sync 18"), x(18), y(9));
    move(x(18), y(10));
    fireEvent.keyDown(window, { key: "a" });
    expect(calendar().getState().drag).not.toBeNull();

    abort();
    up(x(18), y(10));

    expect(calendar().getState().drag).toBeNull();
    expect(slot("event-calendar-drag-carry")).toBeNull();
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it("is abandoned when the calendar unmounts", () => {
    const { unmount } = setup();
    down(button("sync 18"), x(18), y(9));
    move(x(18), y(10));

    unmount();

    expect(document.body).not.toHaveClass("ec-dragging");
    expect(slot("event-calendar-drag-carry")).toBeNull();
  });

  it("marks a refused drop on the cursor, the carry clone and a hint", () => {
    vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(0);
    const { onEventUpdate } = setup({
      canDropEvent: (update) => update.start.getUTCHours() !== 12,
      classNames: { dragCarry: "my-carry", dragCarryInvalid: "my-invalid", dropHint: "my-hint" },
    });
    onEventUpdate.mockReturnValue(false);

    down(button("sync 18"), x(18), y(9));
    move(x(18), y(10));
    const carry = slot("event-calendar-drag-carry");
    expect(carry).toHaveClass("my-carry");
    expect(carry).not.toHaveClass("my-invalid");

    move(x(18), y(12));
    expect(document.body.style.cursor).toBe("not-allowed");
    expect(carry).toHaveClass("my-carry", "my-invalid");
    const hint = slot("event-calendar-drop-hint");
    expect(hint).toHaveClass("my-hint");
    expect(hint?.textContent).not.toBe("");
    move(x(18), y(12, 5));
    expect(slot("event-calendar-drop-hint")).toBe(hint);

    move(x(18), y(14));
    expect(slot("event-calendar-drop-hint")).toBeNull();
    move(x(18), y(12));
    up(x(18), y(12));
    expect(slot("event-calendar-drop-hint")).toBeNull();
  });

  it("draws plain overlays without consumer class names", () => {
    setup({ canDropEvent: () => false });

    down(button("sync 18"), x(18), y(9));
    move(x(18), y(12));

    expect(slot("event-calendar-drag-carry")).toHaveClass("ring-1");
    expect(slot("event-calendar-drop-hint")).toHaveClass("text-destructive");
  });

  it("honours the per-calendar activation distance", () => {
    const { calendar } = setup({ activation: { moveDistancePx: 100 } });

    down(button("sync 18"), x(18), y(9));
    move(x(18), y(10));

    expect(calendar().getState().drag).toBeNull();
    expect(EVENT_CALENDAR_ACTIVATION.moveDistancePx).toBe(5);
  });
});

describe("gestures that start outside the calendar DOM", () => {
  it("measure the registered calendar root", () => {
    const { onEventUpdate } = setup({}, { layout: "grid", portal: true });

    drag(button("sync 18"), [x(18), y(9)], [x(18), y(10)]);

    expect(committed(onEventUpdate)).toMatchObject({ start: "18T10:00" });
    expect(slot("event-calendar-announcer")).toHaveTextContent("Sync");
  });

  it("do nothing when no root is registered", () => {
    const { onEventUpdate, calendar } = setup({}, { layout: "grid", portal: true });
    act(() => calendar().internals.setRootEl(null));

    drag(button("sync 18"), [x(18), y(9)], [x(18), y(10)]);
    drag(button("trip 17"), [x(17), ALL_DAY_Y], [x(19), ALL_DAY_Y]);

    expect(onEventUpdate).not.toHaveBeenCalled();
  });
});

describe("resizing a timed event", () => {
  it("moves one edge and never past the other", () => {
    const { onEventUpdate, calendar } = setup();

    down(button("end of sync 18"), x(18), y(10));
    move(x(18), y(11, 30));
    expect(document.body.style.cursor).toBe("ns-resize");
    expect(calendar().getState().drag).toMatchObject({ kind: "resize-end" });
    up(x(18), y(11, 30));
    expect(committed(onEventUpdate)).toMatchObject({
      start: "18T09:00",
      end: "18T11:30",
      source: "resize-end",
    });

    drag(button("start of sync 18"), [x(18), y(9)], [x(18), y(23)]);
    expect(committed(onEventUpdate)).toMatchObject({
      start: "18T11:15",
      end: "18T11:30",
      source: "resize-start",
    });
    drag(button("end of sync 18"), [x(18), y(11, 30)], [x(18), y(0)]);
    expect(committed(onEventUpdate)).toMatchObject({ start: "18T11:15", end: "18T11:30" });
  });

  it("is live from the press, so a lost focus cancels it before any movement", () => {
    const { calendar, onEventUpdate } = setup();

    down(button("end of sync 18"), x(18), y(10));
    fireEvent.blur(window);
    up(x(18), y(12));
    down(button("end of sync 18"), x(18), y(10));
    up(x(18), y(10));

    expect(onEventUpdate).not.toHaveBeenCalled();
    expect(calendar().getState().drag).toBeNull();
  });
});

describe("resizing where the clocks spring forward", () => {
  // the drawn columns are March 7th, 8th and 9th in New York; 2:00 on the 8th is skipped
  const startOf = (day: number) => new Date(day === 19 ? "2026-03-09T04:00:00Z" : `2026-03-0${day - 10}T05:00:00Z`);
  const gap: CalendarEvent = { id: "gap", title: "Gap", start: at("08T06:00:00"), end: at("08T07:00:00") };

  // a proposed bound reads in New York time, an untouched one still in UTC
  it("refuses a start that the clock puts after the end", () => {
    const { onEventUpdate } = setup(
      { timeZone: "America/New_York", defaultDate: at("08T12:00:00"), defaultEvents: [gap] },
      { layout: "grid", startOf },
    );

    drag(button("start of gap 8"), [x(18), y(1)], [x(18), y(23)]);
    expect(onEventUpdate).not.toHaveBeenCalled();

    drag(button("start of gap 8"), [x(18), y(1)], [x(18), y(1, 30)]);
    expect(committed(onEventUpdate)).toMatchObject({ start: "08T01:30", end: "08T07:00" });
  });
});

describe("bars in the all-day row", () => {
  it("move by the distance travelled from the grabbed day", () => {
    const { onEventUpdate, calendar } = setup();

    // Grabbed on its second day, moved one cell right.
    down(button("trip 18"), x(18), ALL_DAY_Y);
    move(x(19), ALL_DAY_Y);
    expect(calendar().getState().drag).toMatchObject({ proposedDayGranular: true });
    up(x(19), ALL_DAY_Y);

    expect(committed(onEventUpdate)).toMatchObject({
      start: "18T00:00",
      end: "20T00:00",
      allDay: true,
    });
  });

  it("ignore a grab over a day they do not cover", () => {
    const { onEventUpdate } = setup();

    drag(button("trip 17"), [x(19), ALL_DAY_Y], [x(18), ALL_DAY_Y]);
    expect(committed(onEventUpdate)).toMatchObject({ start: "18T00:00", end: "20T00:00" });

    drag(button("sync 18"), [x(17), ALL_DAY_Y], [x(19), ALL_DAY_Y]);
    expect(committed(onEventUpdate)).toMatchObject({ start: "19T00:00", allDay: true });
  });

  it("stay put until the pointer finds a day cell", () => {
    const { onEventUpdate, calendar } = setup({}, { layout: "month" });

    down(button("trip 17"), 900, 900);
    move(950, 950);
    expect(calendar().getState().drag).toBeNull();
    move(x(18), ALL_DAY_Y);
    up(x(18), ALL_DAY_Y);

    expect(committed(onEventUpdate)).toMatchObject({ start: "18T00:00", end: "20T00:00" });
  });

  it("resize by whole days and refuse to invert", () => {
    const { onEventUpdate, calendar } = setup();

    down(button("end of trip 18"), x(18), ALL_DAY_Y);
    move(x(19), ALL_DAY_Y);
    expect(document.body.style.cursor).toBe("ew-resize");
    up(x(19), ALL_DAY_Y);
    expect(committed(onEventUpdate)).toMatchObject({ start: "17T00:00", end: "20T00:00" });

    drag(button("start of trip 18"), [x(17), ALL_DAY_Y], [x(18), ALL_DAY_Y]);
    expect(committed(onEventUpdate)).toMatchObject({ start: "18T00:00", end: "20T00:00" });

    onEventUpdate.mockClear();
    drag(button("end of trip 18"), [x(19), ALL_DAY_Y], [x(17), ALL_DAY_Y]);
    down(button("start of hack 17"), x(17), ALL_DAY_Y);
    move(x(19), ALL_DAY_Y);
    expect(calendar().getState().drag).toBeNull();
    up();
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it("turn into a timed event when moved into the time track", () => {
    const { onEventUpdate } = setup();

    drag(button("trip 17"), [x(17), ALL_DAY_Y], [x(19), y(12)]);

    // the bar fills the column it is dropped on, never a day before it
    expect(committed(onEventUpdate)).toMatchObject({
      start: "19T00:00",
      end: "21T00:00",
      allDay: false,
    });
  });

  it("keep their time and length when a timed one moves by days", () => {
    const { onEventUpdate } = setup();

    drag(button("hack 17"), [x(17), ALL_DAY_Y], [x(18), ALL_DAY_Y]);

    expect(committed(onEventUpdate)).toMatchObject({ start: "18T10:00", end: "19T14:00", allDay: false });
  });

  it("stay all-day when a resize strays into the time track", () => {
    const { onEventUpdate } = setup();

    drag(button("end of trip 18"), [x(18), ALL_DAY_Y], [x(19), y(12)]);
    drag(button("start of trip 17"), [x(17), ALL_DAY_Y], [x(18), y(12)]);
    expect(onEventUpdate).not.toHaveBeenCalled();

    down(button("end of trip 18"), x(18), ALL_DAY_Y);
    move(x(19), ALL_DAY_Y);
    move(x(19), y(12));
    up(x(19), y(12));
    expect(committed(onEventUpdate)).toMatchObject({ end: "20T00:00", allDay: true });
  });

  it("keep their clock time on a timed multi-day resize", () => {
    const { onEventUpdate } = setup();

    drag(button("end of hack 18"), [x(18), ALL_DAY_Y], [x(19), ALL_DAY_Y]);
    expect(committed(onEventUpdate)).toMatchObject({
      start: "17T10:00",
      end: "19T14:00",
      allDay: false,
    });
    drag(button("start of hack 17"), [x(17), ALL_DAY_Y], [x(18), ALL_DAY_Y]);
    expect(committed(onEventUpdate)).toMatchObject({ start: "18T10:00", end: "19T14:00" });

    // An end on midnight is exclusive, so dropping on a day includes all of it.
    drag(button("end of camp 18"), [x(18), ALL_DAY_Y], [x(19), ALL_DAY_Y]);
    expect(committed(onEventUpdate)).toMatchObject({ start: "17T10:00", end: "20T00:00" });
  });

  it("resize to the minute when a timed one is dragged into the time track", () => {
    const { onEventUpdate } = setup();

    drag(button("end of hack 18"), [x(18), ALL_DAY_Y], [x(19), y(12)]);

    expect(committed(onEventUpdate)).toMatchObject({ start: "17T10:00", end: "19T12:00" });
  });
});

describe("long press on touch", () => {
  const touch = { pointerType: "touch" };

  it("picks the event up after the delay, without needing movement", () => {
    vi.useFakeTimers();
    const { onEventUpdate, calendar } = setup();

    down(button("sync 18"), x(18), y(9), touch);
    move(x(18) + 2, y(9), touch);
    expect(calendar().getState().drag).toBeNull();
    act(() => vi.advanceTimersByTime(250));
    expect(calendar().getState().drag).toMatchObject({ kind: "move" });
    move(x(18), y(11), touch);
    up(x(18), y(11), touch);

    expect(committed(onEventUpdate)).toMatchObject({ start: "18T11:00" });
  });

  it("leaves a swipe or a tap alone", () => {
    vi.useFakeTimers();
    const { onEventUpdate, calendar } = setup();

    down(button("end of sync 18"), x(18), y(10), touch);
    move(x(18), y(11), touch);
    act(() => vi.advanceTimersByTime(250));
    expect(calendar().getState().drag).toBeNull();

    down(button("sync 18"), x(18), y(9), touch);
    up(x(18), y(9), touch);
    act(() => vi.advanceTimersByTime(250));

    expect(document.body).not.toHaveClass("ec-dragging");
    expect(onEventUpdate).not.toHaveBeenCalled();
  });
});

describe("drag to create", () => {
  const column = (day: number) => screen.getByTestId(`column ${day}`);
  const cell = (day: number) => screen.getByTestId(`cell ${day}`);
  const range = (onSelectSlot: ReturnType<typeof vi.fn<NonNullable<EventCalendarProps["onSelectSlot"]>>>) => {
    const draft = onSelectSlot.mock.lastCall?.at(0);
    return draft && [short(draft.start), short(draft.end), draft.allDay];
  };

  it("selects a snapped range in one column, in either direction", () => {
    const onSelectSlot = vi.fn<NonNullable<EventCalendarProps["onSelectSlot"]>>();
    const { calendar } = setup({ onSelectSlot });

    down(column(18), x(18), y(9));
    move(x(18), y(9, 2));
    expect(calendar().getState().slotDraft).toBeNull();
    move(x(18), y(10));
    expect(calendar().getState().slotDraft).toMatchObject({ view: "week", allDay: false });
    const draft = calendar().getState().slotDraft;
    move(x(19), y(10, 1));
    expect(calendar().getState().slotDraft).toBe(draft);
    up(x(19), y(10));
    expect(range(onSelectSlot)).toEqual(["18T09:00", "18T10:00", false]);
    expect(calendar().getState().slotDraft).toBeNull();
    expect(calendar().getState().selection.slot).toMatchObject({ allDay: false });

    drag(column(19), [x(19), y(9)], [x(19), y(8)]);
    expect(range(onSelectSlot)).toEqual(["19T08:00", "19T09:00", false]);
  });

  it("selects whole days along the all-day row", () => {
    const onSelectSlot = vi.fn<NonNullable<EventCalendarProps["onSelectSlot"]>>();
    setup({ onSelectSlot });

    drag(cell(17), [x(17), ALL_DAY_Y], [x(19), ALL_DAY_Y]);
    expect(range(onSelectSlot)).toEqual(["17T00:00", "20T00:00", true]);
    drag(cell(19), [x(19), ALL_DAY_Y], [x(18), ALL_DAY_Y]);
    expect(range(onSelectSlot)).toEqual(["18T00:00", "20T00:00", true]);
    drag(cell(18), [x(18), ALL_DAY_Y], [900, 900]);
    expect(range(onSelectSlot)).toEqual(["18T00:00", "19T00:00", true]);
  });

  it("selects whole days on a surface without time columns", () => {
    const onSelectSlot = vi.fn<NonNullable<EventCalendarProps["onSelectSlot"]>>();
    setup({ onSelectSlot }, { layout: "month" });

    drag(cell(17), [x(17), ALL_DAY_Y], [x(18), ALL_DAY_Y]);

    expect(range(onSelectSlot)).toEqual(["17T00:00", "19T00:00", true]);
  });

  it("selects nothing on a click or when the range is refused", () => {
    const onSelectSlot = vi.fn<NonNullable<EventCalendarProps["onSelectSlot"]>>();
    const canSelectSlot = vi.fn<NonNullable<EventCalendarProps["canSelectSlot"]>>(() => false);
    const { calendar } = setup({ onSelectSlot, canSelectSlot });

    down(column(18), x(18), y(9));
    up(x(18), y(9));
    drag(column(18), [x(18), y(9)], [x(18), y(10)]);

    expect(canSelectSlot).toHaveBeenCalled();
    expect(onSelectSlot).not.toHaveBeenCalled();
    expect(calendar().getState().selection.slot).toBeNull();
  });

  it("accepts a range the calendar allows, without a listener", () => {
    const { calendar } = setup({ canSelectSlot: () => true });

    drag(column(18), [x(18), y(9)], [x(18), y(10)]);

    expect(calendar().getState().selection.slot).not.toBeNull();
  });

  it("needs the primary button, selectable slots and an HTML origin", () => {
    const { calendar } = setup();

    down(column(18), x(18), y(9), { button: 2 });
    move(x(18), y(10));
    down(screen.getByTestId("svg"), x(18), y(9));
    move(x(18), y(10));
    act(() => calendar().api.setInteractions({ selectSlot: false }));
    down(column(18), x(18), y(9));
    move(x(18), y(10));

    expect(calendar().getState().slotDraft).toBeNull();
  });
});

describe("refused gestures", () => {
  it.each([
    ["locked", "locked 18", "move", "readOnly"],
    ["pinned", "pinned 18", "move", "disabled"],
    ["unresizable", "end of pinned 18", "resize", "disabled"],
    ["switched off", "sync 18", "move", "interactions-off"],
    ["unresizable by setting", "start of sync 18", "resize", "interactions-off"],
  ])("report a %s event once", (_name, label, gesture, reason) => {
    const onDragBlocked = vi.fn();
    const { calendar, onEventUpdate } = setup({ onDragBlocked });
    if (reason === "interactions-off") {
      act(() => calendar().api.setInteractions({ drag: false, resize: false }));
    }

    down(button(label), x(18), y(9));
    move(x(18), y(9, 2));
    expect(onDragBlocked).not.toHaveBeenCalled();
    move(x(18), y(10), { pointerId: 2 });
    move(x(18), y(10));
    move(x(18), y(11));
    expect(onDragBlocked).toHaveBeenCalledExactlyOnceWith(expect.anything(), { gesture, reason });
    expect(document.body).toHaveClass("ec-drag-blocked");
    expect(document.body.style.cursor).toBe("not-allowed");

    up(0, 0, { pointerId: 2 });
    expect(document.body).toHaveClass("ec-drag-blocked");
    up();
    expect(document.body).not.toHaveClass("ec-drag-blocked");
    expect(document.body.style.cursor).toBe("");
    expect(wasRecentDrag()).toBe(true);
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it("leave no trace when the press never moves, and recover from a lost focus", () => {
    const { calendar } = setup();
    vi.spyOn(performance, "now").mockReturnValue(1e9);

    down(button("locked 18"), x(18), y(11));
    up();
    expect(wasRecentDrag()).toBe(false);

    down(button("locked 18"), x(18), y(11));
    move(x(18), y(12));
    fireEvent.blur(window);
    expect(document.body).not.toHaveClass("ec-drag-blocked");
    expect(calendar().getState().drag).toBeNull();
  });
});

describe("gesture permissions", () => {
  it("reports what each segment allows", () => {
    setup();
    const allowed = (name: string) => button(name).parentElement?.querySelector("output")?.textContent;

    expect(allowed("sync 18")).toBe("true true");
    expect(allowed("locked 18")).toBe("false false");
    expect(allowed("pinned 18")).toBe("false false");
  });

  it("ignores secondary buttons and non-HTML origins", () => {
    const { calendar } = setup();

    down(button("sync 18"), x(18), y(9), { button: 1 });
    down(button("end of sync 18"), x(18), y(10), { button: 1 });
    move(x(18), y(11));

    expect(calendar().getState().drag).toBeNull();
  });

  it("ignores event handles that are not HTML elements", () => {
    const calls: string[] = [];
    function SvgHandles({ calendar }: { calendar: EventCalendarInstance<DataObject> }) {
      const gestures = useEventCalendarGestures();
      const occurrence = calendar.api.getOccurrences().at(0);
      if (!occurrence) return null;
      const segment = segmentOccurrence(occurrence, calendar.getState().visibleRange, "UTC").at(0);
      if (!segment) return null;
      return (
        <svg>
          <rect
            data-testid="move"
            onPointerDown={(e) => {
              gestures.beginMove(e, segment);
              calls.push("move");
            }}
          />
          <rect
            data-testid="resize"
            onPointerDown={(e) => {
              gestures.beginResize(e, segment, "end");
              calls.push("resize");
            }}
          />
        </svg>
      );
    }
    function Host() {
      const calendar = useEventCalendarState({
        timeZone: "UTC",
        defaultView: "week",
        defaultDate: at("18T12:00:00"),
        defaultEvents: EVENTS,
      });
      return (
        <EventCalendar calendar={calendar}>
          <SvgHandles calendar={calendar} />
        </EventCalendar>
      );
    }
    render(<Host />);

    down(screen.getByTestId("move"), 0, 0);
    down(screen.getByTestId("resize"), 0, 0);
    move(100, 100);

    expect(calls).toEqual(["move", "resize"]);
    expect(document.body).not.toHaveClass("ec-dragging");
  });
});

describe("chip press tracking", () => {
  it("counts from the release, so a long press still suppresses the slot click", () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    markChipPress();
    now.mockReturnValue(1299);
    expect(wasRecentChipPress()).toBe(true);
    now.mockReturnValue(5000);
    expect(wasRecentChipPress()).toBe(false);

    fireEvent.pointerUp(window);
    now.mockReturnValue(5100);
    expect(wasRecentChipPress()).toBe(true);
  });
});

describe("edge auto-scroll", () => {
  let frames: Map<number, FrameRequestCallback>;
  let nextFrame = 0;
  const runFrame = () => {
    const pending = [...frames.values()];
    frames.clear();
    act(() => pending.forEach((callback) => callback(0)));
  };

  beforeEach(() => {
    frames = new Map();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      nextFrame += 1;
      frames.set(nextFrame, callback);
      return nextFrame;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      frames.delete(id);
    });
  });

  /** jsdom never scrolls, so give the viewport a clamped scroll position. */
  const scrollable = (start: number) => {
    let top = start;
    const viewport = screen.getByTestId("viewport");
    Object.defineProperty(viewport, "scrollTop", {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = Math.min(1000, Math.max(0, value));
      },
    });
    return viewport;
  };

  it("scrolls near the bottom edge and keeps the proposal under the pointer", () => {
    const { calendar, onEventUpdate } = setup();
    const viewport = scrollable(0);

    down(button("sync 18"), x(18), 300);
    move(x(18), 600);
    const before = calendar().getState().drag?.proposedStart;
    runFrame();
    runFrame();

    expect(viewport.scrollTop).toBe(30);
    expect(calendar().getState().drag?.proposedStart.getTime()).toBeGreaterThan(before?.getTime() ?? 0);
    move(x(18), 475);
    expect(frames.size).toBe(1);
    up(x(18), 475);
    expect(frames.size).toBe(0);
    expect(onEventUpdate).toHaveBeenCalledOnce();
  });

  it("scrolls up near the top edge and stops at the limit", () => {
    setup();
    const viewport = scrollable(10);

    down(button("sync 18"), x(18), 300);
    move(x(18), 100);
    runFrame();
    expect(viewport.scrollTop).toBe(0);
    runFrame();
    expect(frames.size).toBe(0);
  });

  it("leaves the track alone away from the edges and above it", () => {
    setup();
    scrollable(100);

    down(button("sync 18"), x(18), 300);
    move(x(18), 350);
    expect(frames.size).toBe(0);
    move(x(18), ALL_DAY_Y);

    expect(frames.size).toBe(0);
  });
});
