import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { EventCalendar } from "@repo/ui/components/event-calendar/event-calendar";
import { EventCalendarContent } from "@repo/ui/components/event-calendar/event-calendar-content";
import { EventCalendarNav, EventCalendarToolbar } from "@repo/ui/components/event-calendar/event-calendar-nav";
import {
  EventCalendarToneSchema,
  type CalendarEvent,
  type CalendarView,
  type EventCalendarOccurrence,
  type EventCalendarSlotInfo,
  type EventCalendarTone,
} from "@repo/ui/components/event-calendar/event-calendar-types";
import { Field, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { Switch } from "@repo/ui/components/switch";
import { cn } from "cn";
import { addDays, addMinutes, differenceInMinutes, format, setHours, startOfDay, startOfWeek } from "date-fns";
import { PlusIcon } from "lucide-react";
import { Suspense, useRef, useState } from "react";

const COLORS: readonly { readonly value: EventCalendarTone; readonly label: string; readonly swatch: string }[] = [
  { value: "blue", label: "Blue", swatch: "var(--color-blue-500)" },
  { value: "violet", label: "Violet", swatch: "var(--color-violet-500)" },
  { value: "green", label: "Emerald", swatch: "var(--color-emerald-500)" },
  { value: "yellow", label: "Amber", swatch: "var(--color-amber-500)" },
  { value: "red", label: "Rose", swatch: "var(--color-rose-500)" },
];

const START_HOURS = Array.from({ length: 13 }, (_, i) => i + 7); // 7:00 - 19:00
const DURATIONS = [
  { value: 30, label: "30 min" },
  { value: 60, label: "1 hour" },
  { value: 90, label: "1.5 hours" },
  { value: 120, label: "2 hours" },
];

/** The one dialog is a create form when `id` is null and an edit form
 *  otherwise - a single working copy the calendar clicks seed. */
interface EventDraft {
  id: string | null;
  title: string;
  date: Date;
  startHour: number;
  duration: number;
  allDay: boolean;
  color: EventCalendarTone;
}

function buildEvents(anchor: Date): CalendarEvent[] {
  const week = startOfWeek(startOfDay(anchor), { weekStartsOn: 0 });
  const at = (dayOffset: number, hour: number) => setHours(addDays(week, dayOffset), hour);
  return [
    {
      id: "kickoff",
      title: "Project kickoff",
      start: at(1, 10),
      end: at(1, 11),
      color: "blue",
    },
    {
      id: "1on1",
      title: "1:1 with Mia",
      start: at(2, 14),
      end: at(2, 15),
      color: "violet",
    },
    {
      id: "review",
      title: "Design review",
      start: at(4, 11),
      end: at(4, 12),
      color: "green",
    },
    {
      id: "standup",
      title: "Team standup",
      start: at(3, 9),
      end: addMinutes(at(3, 9), 30),
      color: "yellow",
    },
    {
      id: "interview",
      title: "Candidate interview",
      start: at(5, 13),
      end: at(5, 14),
      color: "red",
    },
    {
      id: "retro",
      title: "Sprint retro",
      start: at(5, 16),
      end: at(5, 17),
      color: "violet",
    },
  ];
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
  const [events, setEvents] = useState<readonly CalendarEvent[]>(() => buildEvents(new Date()));
  const [view, setView] = useState<CalendarView>("month");
  const [date, setDate] = useState(() => new Date());
  const counter = useRef(0);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<EventDraft | null>(null);

  // Seed a blank create draft for a given day - shared by the empty-slot click
  // and the header "Add event" button.
  const seedCreate = (date: Date) => {
    setDraft({
      id: null,
      title: "",
      date: startOfDay(date),
      startHour: 9,
      duration: 60,
      allDay: false,
      color: "blue",
    });
    setOpen(true);
  };

  // Empty slot → create draft. Month cells report allDay with no `end`, so the
  // form starts as a sensible timed event the user can adjust.
  const openCreate = (slot: EventCalendarSlotInfo) => seedCreate(slot.date);

  // Event click → seed an edit draft from the event itself (source of truth).
  const openEdit = (occurrence: EventCalendarOccurrence) => {
    const event = occurrence.event;
    setDraft({
      id: event.id,
      title: event.title,
      date: startOfDay(event.start),
      startHour: event.start.getHours(),
      duration: Math.max(30, differenceInMinutes(event.end, event.start)),
      allDay: event.allDay ?? false,
      color: EventCalendarToneSchema.catch("blue").parse(event.color),
    });
    setOpen(true);
  };

  // Both buttons live in the dialog, which only renders with a draft, and Save
  // is disabled until that draft has a title.
  const save = (current: EventDraft) => {
    const start = current.allDay ? current.date : setHours(current.date, current.startHour);
    const end = current.allDay ? addDays(current.date, 1) : addMinutes(start, current.duration);
    const patch = {
      title: current.title.trim(),
      start,
      end,
      allDay: current.allDay,
      color: current.color,
    };
    if (current.id === null) {
      const added: CalendarEvent = { id: `evt-${String(counter.current++)}`, ...patch };
      setEvents((all) => [...all, added]);
    } else {
      setEvents((all) => all.map((event) => (event.id === current.id ? { ...event, ...patch } : event)));
    }
    setOpen(false);
  };

  const remove = (id: string) => {
    setEvents((all) => all.filter((event) => event.id !== id));
    setOpen(false);
  };

  // A constant, so the delete handler keeps the "already saved" narrowing.
  const savedId = draft?.id ?? null;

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
            onSlotClick={openCreate}
            onEventClick={(occurrence, e) => {
              // open the editor instead of the built-in selection tint
              e.preventDefault();
              openEdit(occurrence);
            }}
            // the dialog owns creation; drag/resize reschedules and persists
            interactions={{ drag: true, resize: true, selectSlot: false }}
            className="h-[640px] w-full rounded-[inherit]"
          >
            <div className="flex flex-wrap items-center gap-2 pe-2">
              <EventCalendarNav className="min-w-0 flex-1" />
              <EventCalendarToolbar>
                <Button size="sm" onClick={() => seedCreate(new Date())}>
                  <PlusIcon className="size-4" aria-hidden="true" />
                  Add event
                </Button>
              </EventCalendarToolbar>
            </div>
            <EventCalendarContent />
          </EventCalendar>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        {draft && (
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>{draft.id !== null ? "Edit event" : "New event"}</DialogTitle>
              <DialogDescription>{format(draft.date, "EEEE, MMMM d, yyyy")}</DialogDescription>
            </DialogHeader>

            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="ec-crud-title">Title</FieldLabel>
                <Input
                  id="ec-crud-title"
                  placeholder="Add a title"
                  value={draft.title}
                  autoFocus
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </Field>

              <Field>
                <FieldLabel>Color</FieldLabel>
                <div className="flex gap-2">
                  {COLORS.map((color) => (
                    <button
                      key={color.value}
                      type="button"
                      aria-label={color.label}
                      aria-pressed={draft.color === color.value}
                      onClick={() => setDraft({ ...draft, color: color.value })}
                      style={{ backgroundColor: color.swatch }}
                      className={cn(
                        "size-6 rounded-full ring-offset-background transition",
                        draft.color === color.value && "ring-2 ring-ring ring-offset-2",
                      )}
                    />
                  ))}
                </div>
              </Field>

              {!draft.allDay && (
                <div className="grid grid-cols-2 gap-3">
                  <Field>
                    <FieldLabel htmlFor="ec-crud-start">Start</FieldLabel>
                    <Select
                      items={START_HOURS.map((hour) => ({ value: String(hour), label: `${String(hour).padStart(2, "0")}:00` }))}
                      value={String(draft.startHour)}
                      onValueChange={(value) => setDraft({ ...draft, startHour: Number(value) })}
                    >
                      <SelectTrigger id="ec-crud-start" size="sm">
                        <SelectValue>{`${String(draft.startHour).padStart(2, "0")}:00`}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {START_HOURS.map((hour) => (
                          <SelectItem key={hour} value={String(hour)}>
                            {`${String(hour).padStart(2, "0")}:00`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="ec-crud-duration">Duration</FieldLabel>
                    <Select
                      items={DURATIONS.map((option) => ({ value: String(option.value), label: option.label }))}
                      value={String(draft.duration)}
                      onValueChange={(value) => setDraft({ ...draft, duration: Number(value) })}
                    >
                      <SelectTrigger id="ec-crud-duration" size="sm">
                        <SelectValue>
                          {DURATIONS.find((d) => d.value === draft.duration)?.label ?? `${draft.duration} min`}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {DURATIONS.map((option) => (
                          <SelectItem key={option.value} value={String(option.value)}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              )}

              <Field orientation="horizontal">
                <FieldLabel htmlFor="ec-crud-allday" className="font-normal">
                  All day
                </FieldLabel>
                <Switch id="ec-crud-allday" checked={draft.allDay} onCheckedChange={(allDay) => setDraft({ ...draft, allDay })} />
              </Field>
            </FieldGroup>

            <DialogFooter className="sm:justify-between">
              {savedId !== null ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => remove(savedId)}
                >
                  Delete
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <DialogClose render={<Button variant="outline" size="sm" />}>Cancel</DialogClose>
                <Button size="sm" onClick={() => save(draft)} disabled={!draft.title.trim()}>
                  {draft.id !== null ? "Save changes" : "Create event"}
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
