"use client";

import { createEventCalendarCore, type EventCalendarCore } from "@repo/ui/components/event-calendar/event-calendar";
import {
  createEventCalendarAgendaView,
  type EventCalendarAgendaParts,
} from "@repo/ui/components/event-calendar/event-calendar-agenda-view";
import {
  createEventCalendarContent,
  type EventCalendarContentParts,
} from "@repo/ui/components/event-calendar/event-calendar-content";
import {
  createEventCalendarGestures,
  type EventCalendarGestureParts,
} from "@repo/ui/components/event-calendar/event-calendar-dnd";
import { createEventCalendarChip, type EventCalendarChipParts } from "@repo/ui/components/event-calendar/event-calendar-event";
import {
  createEventCalendarMonthView,
  type EventCalendarMonthParts,
} from "@repo/ui/components/event-calendar/event-calendar-month-view";
import { createEventCalendarNav, type EventCalendarNavParts } from "@repo/ui/components/event-calendar/event-calendar-nav";
import {
  createEventCalendarResourceView,
  type EventCalendarResourceParts,
} from "@repo/ui/components/event-calendar/event-calendar-resource-view";
import {
  createEventCalendarTimeGrid,
  type EventCalendarTimeGridParts,
} from "@repo/ui/components/event-calendar/event-calendar-time-grid";

/** Every component and hook of a calendar, all typed to one event data type. */
type TypedEventCalendar<TData extends object> = EventCalendarCore<TData> &
  EventCalendarGestureParts<TData> &
  EventCalendarChipParts<TData> &
  EventCalendarMonthParts<TData> &
  EventCalendarTimeGridParts &
  EventCalendarAgendaParts &
  EventCalendarResourceParts &
  EventCalendarNavParts &
  EventCalendarContentParts;

/**
 * Builds a calendar whose events carry `TData`. The type flows from the props to
 * every callback and hook, because the calendar has contexts of its own. Call it
 * once at module level, and use only the returned components inside its
 * `EventCalendar`: the package's default components read the default contexts.
 */
function createEventCalendar<TData extends object>(): TypedEventCalendar<TData> {
  const core = createEventCalendarCore<TData>();
  const gestures = createEventCalendarGestures(core);
  const chip = createEventCalendarChip({ ...core, ...gestures });
  const kit = { ...core, ...gestures, ...chip };
  const month = createEventCalendarMonthView(kit);
  const timeGrid = createEventCalendarTimeGrid(kit);
  const agenda = createEventCalendarAgendaView(kit);
  const resource = createEventCalendarResourceView(kit, timeGrid);
  const views = { ...month, ...timeGrid, ...agenda, ...resource };

  return {
    ...kit,
    ...views,
    ...createEventCalendarNav(core),
    ...createEventCalendarContent(core, views),
  };
}

export { createEventCalendar };
export type { TypedEventCalendar };
