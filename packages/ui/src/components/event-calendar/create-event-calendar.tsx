/**
 * A calendar whose hooks know the event data type. Call it once, at module level:
 *
 *   const { EventCalendar, useEventCalendarOccurrences } = createEventCalendar<Booking>()
 *
 * Its `EventCalendar` is the kit's generic one (so every callback and render prop already receives typed events)
 * and also publishes its `events` through this factory's own context. A hook looks each occurrence's event up
 * there, so nothing is asserted. The views, the nav and the content are the package's own components.
 */
import {
  EventCalendar as BaseEventCalendar,
  useEventCalendar as useBaseEventCalendar,
  useEventCalendarDay as useBaseEventCalendarDay,
  useEventCalendarOccurrences as useBaseEventCalendarOccurrences,
  useEventCalendarWeek as useBaseEventCalendarWeek,
  type EventCalendarApi,
  type EventCalendarContextValue,
  type EventCalendarOverlapCandidate,
  type EventCalendarProps,
  type EventCalendarState,
  type UseEventCalendarDayResult,
  type UseEventCalendarWeekResult,
} from "@repo/ui/components/event-calendar/event-calendar";
import type {
  CalendarEvent,
  EventCalendarDateRange,
  EventCalendarOccurrence,
  EventCalendarSegment,
  EventCalendarTimedSegment,
  EventCalendarWeekBar,
} from "@repo/ui/components/event-calendar/event-calendar-types";
import * as React from "react";

interface TypedEventCalendarState<TData extends object> extends Omit<EventCalendarState, "events"> {
  readonly events: readonly CalendarEvent<TData>[];
}

interface TypedEventCalendarApi<TData extends object> extends Omit<EventCalendarApi, "getOccurrencesForDay" | "findOverlapping"> {
  readonly getOccurrencesForDay: (day: Date) => readonly EventCalendarOccurrence<TData>[];
  readonly findOverlapping: (candidate: EventCalendarOverlapCandidate) => readonly EventCalendarOccurrence<TData>[];
}

interface TypedEventCalendarContextValue<TData extends object> extends Omit<EventCalendarContextValue, "state" | "api"> {
  readonly state: TypedEventCalendarState<TData>;
  readonly api: TypedEventCalendarApi<TData>;
}

interface TypedEventCalendarDayResult<TData extends object> extends Omit<UseEventCalendarDayResult, "segments"> {
  readonly segments: {
    readonly allDay: readonly EventCalendarSegment<TData>[];
    readonly timed: readonly EventCalendarTimedSegment<TData>[];
  };
}

interface TypedEventCalendarWeekResult<TData extends object> extends Omit<UseEventCalendarWeekResult, "bars"> {
  readonly bars: readonly EventCalendarWeekBar<TData>[];
}

interface EventCalendarKit<TData extends object> {
  readonly EventCalendar: (props: EventCalendarProps<TData>) => React.JSX.Element;
  readonly useEventCalendar: () => TypedEventCalendarContextValue<TData>;
  readonly useEventCalendarOccurrences: (range?: EventCalendarDateRange) => readonly EventCalendarOccurrence<TData>[];
  readonly useEventCalendarDay: (day: Date) => TypedEventCalendarDayResult<TData>;
  readonly useEventCalendarWeek: (day: Date) => TypedEventCalendarWeekResult<TData>;
}

type EventsById<TData extends object> = ReadonlyMap<string, CalendarEvent<TData>>;

/** The entries of `items` carrying their typed event; one whose event has left the array is dropped. */
function typed<TItem, TResult, TData extends object>(
  items: readonly TItem[],
  eventsById: EventsById<TData>,
  idOf: (item: TItem) => string,
  retype: (item: TItem, event: CalendarEvent<TData>) => TResult,
): readonly TResult[] {
  return items.flatMap((item: TItem): TResult[] => {
    const event = eventsById.get(idOf(item));
    return event === undefined ? [] : [retype(item, event)];
  });
}

function typedOccurrences<TData extends object>(
  occurrences: readonly EventCalendarOccurrence[],
  eventsById: EventsById<TData>,
): readonly EventCalendarOccurrence<TData>[] {
  return typed(
    occurrences,
    eventsById,
    (occurrence: EventCalendarOccurrence): string => occurrence.eventId,
    (occurrence: EventCalendarOccurrence, event: CalendarEvent<TData>): EventCalendarOccurrence<TData> => ({
      ...occurrence,
      event,
    }),
  );
}

/** Builds a calendar and the hooks that read it back with the same TData. */
function createEventCalendar<TData extends object>(): EventCalendarKit<TData> {
  const EventsContext = React.createContext<readonly CalendarEvent<TData>[] | null>(null);

  function EventCalendar(props: EventCalendarProps<TData>): React.JSX.Element {
    return (
      <EventsContext.Provider value={props.events}>
        <BaseEventCalendar<TData> {...props} />
      </EventsContext.Provider>
    );
  }

  function useTypedEvents(): { readonly events: readonly CalendarEvent<TData>[]; readonly eventsById: EventsById<TData> } {
    const events = React.useContext(EventsContext);
    if (events === null) {
      throw new Error("This hook must be used within this createEventCalendar's <EventCalendar>");
    }
    return React.useMemo(
      () => ({
        events,
        eventsById: new Map(events.map((event: CalendarEvent<TData>): [string, CalendarEvent<TData>] => [event.id, event])),
      }),
      [events],
    );
  }

  function useEventCalendar(): TypedEventCalendarContextValue<TData> {
    const { events, eventsById } = useTypedEvents();
    const context = useBaseEventCalendar();
    const { api, state } = context;
    return {
      ...context,
      state: { ...state, events },
      api: {
        ...api,
        getOccurrencesForDay: (day: Date): readonly EventCalendarOccurrence<TData>[] =>
          typedOccurrences(api.getOccurrencesForDay(day), eventsById),
        findOverlapping: (candidate: EventCalendarOverlapCandidate): readonly EventCalendarOccurrence<TData>[] =>
          typedOccurrences(api.findOverlapping(candidate), eventsById),
      },
    };
  }

  function useEventCalendarOccurrences(range?: EventCalendarDateRange): readonly EventCalendarOccurrence<TData>[] {
    const { eventsById } = useTypedEvents();
    const occurrences = useBaseEventCalendarOccurrences(range);
    return React.useMemo(() => typedOccurrences(occurrences, eventsById), [occurrences, eventsById]);
  }

  /** `segments` carrying typed events. */
  function typedSegments<TSegment extends EventCalendarSegment>(
    segments: readonly TSegment[],
    eventsById: EventsById<TData>,
  ): readonly (TSegment & EventCalendarSegment<TData>)[] {
    return typed(
      segments,
      eventsById,
      (segment: TSegment): string => segment.occurrence.eventId,
      (segment: TSegment, event: CalendarEvent<TData>): TSegment & EventCalendarSegment<TData> => ({
        ...segment,
        occurrence: { ...segment.occurrence, event },
      }),
    );
  }

  function useEventCalendarDay(day: Date): TypedEventCalendarDayResult<TData> {
    const { eventsById } = useTypedEvents();
    const { segments, ...flags } = useBaseEventCalendarDay(day);
    return {
      ...flags,
      segments: { allDay: typedSegments(segments.allDay, eventsById), timed: typedSegments(segments.timed, eventsById) },
    };
  }

  function useEventCalendarWeek(day: Date): TypedEventCalendarWeekResult<TData> {
    const { eventsById } = useTypedEvents();
    const { bars, ...row } = useBaseEventCalendarWeek(day);
    return { ...row, bars: typedSegments(bars, eventsById) };
  }

  return { EventCalendar, useEventCalendar, useEventCalendarOccurrences, useEventCalendarDay, useEventCalendarWeek };
}

export { createEventCalendar };
export type {
  EventCalendarKit,
  TypedEventCalendarApi,
  TypedEventCalendarContextValue,
  TypedEventCalendarDayResult,
  TypedEventCalendarState,
  TypedEventCalendarWeekResult,
};
