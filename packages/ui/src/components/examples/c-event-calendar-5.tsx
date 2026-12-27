import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import { createEventCalendar } from "@repo/ui/components/event-calendar/create-event-calendar";
import { type EventCalendarRenderEventProps } from "@repo/ui/components/event-calendar/event-calendar";
import { EventCalendarContent } from "@repo/ui/components/event-calendar/event-calendar-content";
import { EventCalendarNav, EventCalendarToolbar } from "@repo/ui/components/event-calendar/event-calendar-nav";
import type {
  CalendarEvent,
  CalendarView,
  EventCalendarSlotDraft,
  EventCalendarTone,
} from "@repo/ui/components/event-calendar/event-calendar-types";
import { addMinutes, differenceInMinutes, setHours, startOfDay } from "date-fns";
import { ListIcon, PlusIcon } from "lucide-react";
import { useState, Suspense, useRef } from "react";

/** Each service type carries its own Tailwind hue, so the day reads as a
 *  color-coded schedule at a glance. */
type Service = "consultation" | "followup" | "assessment" | "therapy";

const SERVICE: Record<Service, { label: string; color: EventCalendarTone }> = {
  consultation: { label: "Consultation", color: "violet" },
  followup: { label: "Follow-up", color: "brand" },
  assessment: { label: "Assessment", color: "yellow" },
  therapy: { label: "Therapy", color: "red" },
};

const NEW_COLOR: EventCalendarTone = "green";

interface ApptData {
  client: string;
  initials: string;
  avatar?: string;
  service?: Service;
}

const { EventCalendar } = createEventCalendar<ApptData>();

/** A consultant's day with color-coded appointments and deliberate gaps to
 *  drag into - anchored to today so the day view opens on real appointments. */
function buildAppointments(anchor: Date): CalendarEvent<ApptData>[] {
  const base = startOfDay(anchor);
  const at = (hour: number, minute = 0) => addMinutes(setHours(base, hour), minute);

  const appt = (
    id: string,
    client: string,
    initials: string,
    avatar: string,
    service: Service,
    startHour: number,
    startMinute: number,
    minutes: number,
  ): CalendarEvent<ApptData> => {
    const start = at(startHour, startMinute);
    return {
      id,
      title: client,
      start,
      end: addMinutes(start, minutes),
      color: SERVICE[service].color,
      data: { client, initials, avatar, service },
    };
  };

  return [
    appt("a1", "Dana Whitfield", "DW", "https://randomuser.me/api/portraits/women/44.jpg", "consultation", 9, 0, 45),
    appt("a2", "Marco Reyes", "MR", "https://randomuser.me/api/portraits/men/32.jpg", "followup", 11, 0, 45),
    appt("a3", "Priya Nair", "PN", "https://randomuser.me/api/portraits/women/68.jpg", "assessment", 14, 0, 60),
    appt("a4", "Leon Fischer", "LF", "https://randomuser.me/api/portraits/men/75.jpg", "therapy", 16, 0, 45),
  ];
}

const SERVICES = new Map(
  Object.values(SERVICE).map((service): [string | undefined, (typeof SERVICE)[Service]] => [
    service.label.toLowerCase().replace("-", ""),
    service,
  ]),
);

/** Richer chip via `renderEvent`: an initials badge, the client name, and - when
 *  the block is tall enough - the service type on a second aligned line. */
function renderChip({ occurrence }: EventCalendarRenderEventProps<ApptData>): React.JSX.Element {
  const data = occurrence.event.data;
  const service = SERVICES.get(data?.service);
  const minutes = differenceInMinutes(occurrence.end, occurrence.start);

  return (
    <span className="flex h-full w-full min-w-0 flex-col justify-start gap-0.5">
      <span className="flex min-w-0 items-center gap-1.5">
        <Avatar className="size-5 shrink-0">
          {data?.avatar && <AvatarImage src={data.avatar} alt={data.client} />}
          <AvatarFallback className="bg-(--ec-event-color)/25 text-[9px] font-semibold text-(--ec-event-color)">
            {data?.initials}
          </AvatarFallback>
        </Avatar>
        <span className="truncate font-medium">{data?.client}</span>
      </span>
      {service && minutes >= 45 && (
        <span className="truncate ps-[1.625rem] text-[11px] font-medium text-(--ec-event-color)">{service.label}</span>
      )}
    </span>
  );
}

// It reads the clock while rendering: under Suspense, a prerendered page
// (Next.js Cache Components) leaves it out of the static shell.
export function Pattern(): React.JSX.Element {
  return (
    <Suspense>
      <EventCalendarDemo />
    </Suspense>
  );
}

function EventCalendarDemo(): React.JSX.Element {
  // The calendar is controlled: this component owns its events, view and date.
  const [events, setEvents] = useState<readonly CalendarEvent<ApptData>[]>(() => buildAppointments(new Date()));
  const [view, setView] = useState<CalendarView>("day");
  const [date, setDate] = useState(() => new Date());
  const counter = useRef(0);

  const appointment = (start: Date, end: Date): CalendarEvent<ApptData> => ({
    id: `appt-${String(counter.current++)}`,
    title: "New appointment",
    start,
    end,
    color: NEW_COLOR,
    data: { client: "New appointment", initials: "+" },
  });
  const isFree = (start: Date, end: Date): boolean => !events.some((event) => event.start < end && event.end > start);

  // Drag across an open span to book it. The calendar reports the drawn slot
  // but does NOT insert anything - `onSelectSlot` is where the appointment is
  // actually created, so real apps can open a form or hit an API here instead.
  const bookSlot = (slot: EventCalendarSlotDraft) => {
    const added = appointment(slot.start, slot.end);
    setEvents((current) => [...current, added]);
  };

  // Refuse a draw that would overlap an existing appointment - no
  // double-booking. Returning false cancels the create gesture.
  const canBook = (slot: EventCalendarSlotDraft) => isFree(slot.start, slot.end);

  // Book the first open 45-minute slot in business hours and jump to it - the
  // toolbar shortcut for the same thing the drag gesture does.
  const addAppointment = () => {
    const base = startOfDay(new Date());
    for (let minutes = 9 * 60; minutes + 45 <= 18 * 60; minutes += 30) {
      const start = addMinutes(base, minutes);
      const end = addMinutes(start, 45);
      if (isFree(start, end)) {
        const added = appointment(start, end);
        setEvents((current) => [...current, added]);
        setDate(start);
        return;
      }
    }
  };

  return (
    <div className="w-full p-4">
      <Card className="w-full py-0">
        <CardContent className="rounded-[inherit] p-0">
          <EventCalendar
            events={events}
            onEventsChange={setEvents}
            view={view}
            onViewChange={setView}
            date={date}
            onDateChange={setDate}
            dayStartHour={9}
            dayEndHour={18}
            interval={30}
            snapDuration={15}
            renderEvent={renderChip}
            onSelectSlot={bookSlot}
            canSelectSlot={canBook}
            // booking is the whole point: drag an empty span to create; moving
            // and resizing existing appointments stays on for rescheduling
            interactions={{ drag: true, resize: true, selectSlot: true }}
            className="h-[600px] w-full rounded-[inherit]"
          >
            <div className="flex flex-wrap items-center gap-2 pe-2">
              {/* the switcher is on: booking lives in the day view, but the week
                  and month give the same appointments a wider context */}
              <EventCalendarNav className="min-w-0 flex-1" />
              <EventCalendarToolbar>
                <Button variant="outline" size="sm" onClick={() => setView("agenda")}>
                  <ListIcon className="size-4" aria-hidden="true" />
                  Agenda
                </Button>
                <Button size="sm" onClick={addAppointment}>
                  <PlusIcon className="size-4" aria-hidden="true" />
                  New appointment
                </Button>
              </EventCalendarToolbar>
            </div>
            <EventCalendarContent />
          </EventCalendar>
          <p className="border-t px-4 py-3 text-xs text-muted-foreground">
            Drag across an open time to book an appointment. Slots that overlap an existing booking are blocked.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
