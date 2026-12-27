import { createEventCalendar } from "@repo/ui/components/event-calendar/create-event-calendar";
import type { CalendarEvent } from "@repo/ui/components/event-calendar/event-calendar-types";
import { render, screen } from "@testing-library/react";

// "Today" must not depend on the day the suite runs. Only Date is faked, so timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

interface Booking {
  readonly guest: string;
}

const {
  EventCalendar,
  EventCalendarContent,
  EventCalendarNav,
  useEventCalendar,
  useEventCalendarDay,
  useEventCalendarEventChip,
  useEventCalendarOccurrences,
} = createEventCalendar<Booking>();

const EVENTS: CalendarEvent<Booking>[] = [
  {
    id: "stay",
    title: "Stay",
    start: new Date("2026-03-18T09:00:00Z"),
    end: new Date("2026-03-18T10:00:00Z"),
    data: { guest: "Ada" },
  },
];

/** Reads the data through the hooks; `guest` type-checks because it is `Booking` all the way. */
const Guests = (): React.JSX.Element => {
  const fromApi = useEventCalendar()
    .api.getEvents()
    .map((event) => event.data?.guest);
  const fromRange = useEventCalendarOccurrences().map((occurrence) => occurrence.event.data?.guest);
  const fromDay = useEventCalendarDay(new Date("2026-03-18T12:00:00Z")).segments.timed.map(
    (segment) => segment.occurrence.event.data?.guest,
  );
  return <output>{[fromApi, fromRange, fromDay].join("|")}</output>;
};

const Chip = (): React.JSX.Element => (
  <span>{`chip for ${useEventCalendarEventChip().occurrence.event.data?.guest ?? "nobody"}`}</span>
);

describe("createEventCalendar", () => {
  it.each<[view: "month" | "week" | "day" | "days" | "agenda" | "resource"]>([
    ["month"],
    ["week"],
    ["day"],
    ["days"],
    ["agenda"],
    ["resource"],
  ])("hands typed data to the renderers and hooks in the %s view", (view) => {
    render(
      <EventCalendar
        timeZone="UTC"
        view={view}
        date={new Date("2026-03-18T12:00:00Z")}
        resources={[]}
        defaultEvents={EVENTS}
        renderEvent={({ occurrence }) => (
          <>
            {`render ${occurrence.event.data?.guest ?? "nobody"}`}
            <Chip />
          </>
        )}
        renderAgendaEvent={({ occurrence }) => (
          <>
            {`render ${occurrence.event.data?.guest ?? "nobody"}`}
            <Chip />
          </>
        )}
      >
        <EventCalendarNav />
        <Guests />
        <EventCalendarContent />
      </EventCalendar>,
    );

    expect(screen.getByRole("status", { name: "" })).toHaveTextContent("Ada|Ada|Ada");
    if (view !== "resource") {
      expect(screen.getByText("render Ada", { exact: false })).toHaveTextContent("chip for Ada");
    }
  });

  it("keeps its contexts apart from every other calendar", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const other = createEventCalendar<Booking>();

    expect(() =>
      render(
        <EventCalendar>
          <other.EventCalendarContent />
        </EventCalendar>,
      ),
    ).toThrow("needs an <EventCalendar>");
    vi.restoreAllMocks();
  });
});
