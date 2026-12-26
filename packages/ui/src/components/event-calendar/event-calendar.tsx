"use client"

import type { DataObject, DataValue } from "@repo/ui/lib/types"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type Context,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import {
  mergeEventCalendarI18n,
  type EventCalendarI18nConfig,
  type EventCalendarI18nOverrides,
} from "@repo/ui/components/event-calendar/event-calendar-i18n"
import {
  buildEventIndex,
  defaultEventOrder,
  eventsOverlap,
  getDayKey,
  getRangeKey,
  getViewDateRange,
  stepDate,
  toZoned,
  zonedStartOfDay,
  type EventCalendarDayBucket,
  type EventCalendarIndex,
  type WeekStartsOn,
} from "@repo/ui/components/event-calendar/event-calendar-lib"
import type {
  CalendarEvent,
  CalendarView,
  EventCalendarDateRange,
  EventCalendarDragState,
  EventCalendarEventId,
  EventCalendarInteractions,
  EventCalendarOccurrence,
  EventCalendarOffDaysConfig,
  EventCalendarProposedUpdate,
  EventCalendarRangeInfo,
  EventCalendarResource,
  EventCalendarSegment,
  EventCalendarSelection,
  EventCalendarSlotDraft,
  EventCalendarSlotInfo,
  EventCalendarState,
  EventCalendarUpdateResult,
  EventCalendarViewSettings,
} from "@repo/ui/components/event-calendar/event-calendar-types"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { addDays, type Locale } from "date-fns"

import { cn } from "cn"

// `process` for the type checker only: a Vite app has no Node types, and
// every bundler (Vite in dev and build, Next, webpack) replaces
// process.env.NODE_ENV before a browser runs it.
declare const process: { env: { NODE_ENV?: string } }

const BASE_VIEWS: CalendarView[] = ["month", "week", "day", "days", "agenda"]
const ALL_VIEWS: CalendarView[] = [...BASE_VIEWS, "resource"]

const DEFAULT_INTERACTIONS: EventCalendarInteractions = {
  drag: true,
  resize: true,
  selectSlot: true,
}

const EMPTY_SELECTION: EventCalendarSelection = { eventKeys: [], slot: null }

// The anchor and range of a pending calendar (datePending): no view renders
// them, and they are not a clock read.
const PENDING_DATE = new Date(0)
const PENDING_RANGE = { start: PENDING_DATE, end: PENDING_DATE }

// The clock has no event to subscribe to, so these snapshots are read on every
// render. Their server half reads no clock: the server, and the hydration
// render after it, renders the same markup whenever it runs.
const subscribeToClock = () => () => {}
const onClient = () => true
const onServer = () => false
const noTodayKey = () => ""

// resolveSettings runs on every render, so a freshly allocated default would
// bust the view memos keyed on it (the month grid rebuilds its 42 zoned day
// starts whenever weekendDays changes identity). Shared, never mutated.
const DEFAULT_WEEKEND_DAYS: number[] = [0, 6]
const EMPTY_RESOURCES: EventCalendarResource[] = []
function defaultEventPriority<TData extends object>(
  event: CalendarEvent<TData>
): number {
  return event.priority ?? 0
}

type EventOrder<TData extends object> = (
  a: EventCalendarOccurrence<TData>,
  b: EventCalendarOccurrence<TData>
) => number

type PriorityEventOrder<TData extends object> = (
  getEventPriority: (event: CalendarEvent<TData>) => number
) => EventOrder<TData>

// Priority-aware default order, cached on the resolver identity: eventOrder is
// part of the index cache key, so a fresh closure per render would rebuild the
// whole index on every render. One cache per store.
function createPriorityEventOrder<
  TData extends object,
>(): PriorityEventOrder<TData> {
  const cache = new WeakMap<
    (event: CalendarEvent<TData>) => number,
    EventOrder<TData>
  >()
  return (getEventPriority) => {
    const cached = cache.get(getEventPriority)
    if (cached) return cached
    // higher priority packs and orders first; ties fall through to the
    // start/duration/key default
    const order: EventOrder<TData> = (a, b) =>
      getEventPriority(b.event) - getEventPriority(a.event) ||
      defaultEventOrder(a, b)
    cache.set(getEventPriority, order)
    return order
  }
}

interface EventCalendarCallbacks<TData extends object = DataObject> {
  onEventClick?: (
    occurrence: EventCalendarOccurrence<TData>,
    e: React.MouseEvent
  ) => void
  onEventDoubleClick?: (
    occurrence: EventCalendarOccurrence<TData>,
    e: React.MouseEvent
  ) => void
  onEventUpdate?: (
    update: EventCalendarProposedUpdate<TData>
  ) => EventCalendarUpdateResult
  canDropEvent?: (update: EventCalendarProposedUpdate<TData>) => boolean
  /**
   * A move/resize was attempted on an event that cannot be dragged (readOnly,
   * per-event draggable/resizable false, or the interaction is off). Fires once
   * per gesture when the pointer crosses the activation threshold; the calendar
   * shows a not-allowed cursor for the duration but never picks the message -
   * broadcast it here so the consumer can surface a custom one.
   */
  onDragBlocked?: (
    occurrence: EventCalendarOccurrence<TData>,
    info: {
      gesture: "move" | "resize"
      reason: "readOnly" | "disabled" | "interactions-off"
    }
  ) => void
  onSlotClick?: (slot: EventCalendarSlotInfo, e: React.MouseEvent) => void
  onSelectSlot?: (slot: EventCalendarSlotDraft) => void
  canSelectSlot?: (slot: EventCalendarSlotDraft) => boolean
  onRangeChange?: (info: EventCalendarRangeInfo) => void
  onViewChange?: (view: CalendarView) => void
  onDateChange?: (date: Date) => void
  onDayCountChange?: (count: number) => void
  onSelectionChange?: (selection: EventCalendarSelection) => void
  onInteractionsChange?: (interactions: EventCalendarInteractions) => void
  onViewSettingsChange?: (viewSettings: EventCalendarViewSettings) => void
  onEventsChange?: (events: CalendarEvent<TData>[]) => void
  onMoreClick?: (
    day: Date,
    segments: EventCalendarOccurrence<TData>[],
    e: React.MouseEvent
  ) => void | false
}

interface UseEventCalendarStateOptions<
  TData extends object = DataObject,
> extends EventCalendarCallbacks<TData> {
  events?: CalendarEvent<TData>[]
  defaultEvents?: CalendarEvent<TData>[]
  view?: CalendarView
  defaultView?: CalendarView
  date?: Date
  defaultDate?: Date
  dayCount?: number
  defaultDayCount?: number
  selection?: EventCalendarSelection
  defaultSelection?: EventCalendarSelection
  interactions?: Partial<EventCalendarInteractions>
  defaultInteractions?: Partial<EventCalendarInteractions>
  viewSettings?: EventCalendarViewSettings
  defaultViewSettings?: EventCalendarViewSettings
  loading?: boolean
  views?: CalendarView[]
  timeZone?: string
  locale?: Locale
  weekStartsOn?: WeekStartsOn
  dayStartHour?: number
  dayEndHour?: number
  slotDuration?: number
  snapDuration?: number
  agendaDayCount?: number
  fixedWeeks?: boolean
  showOutsideDays?: boolean
  i18n?: EventCalendarI18nOverrides
  /** Bookable resources for the resource view. */
  resources?: EventCalendarResource[]
  getEventPriority?: (event: CalendarEvent<TData>) => number
  eventOrder?: (
    a: EventCalendarOccurrence<TData>,
    b: EventCalendarOccurrence<TData>
  ) => number
  getOccurrences?: (
    event: CalendarEvent<TData>,
    range: EventCalendarDateRange,
    ctx: { timeZone: string }
  ) => Array<{ start: Date; end: Date }> | null
  /**
   * Weekday numbers (0 = Sunday) treated as the weekend by the "weekends"
   * view toggle. @default [0, 6]
   */
  weekendDays?: number[]
  /** Pointer-gesture tuning (activation distances, touch delay, autoscroll). */
  activation?: Partial<EventCalendarActivationConfig>
}

interface EventCalendarActivationConfig {
  moveDistancePx: number
  createDistancePx: number
  touchDelayMs: number
  touchTolerancePx: number
  autoScrollEdgePx: number
  autoScrollMaxStepPx: number
}

/**
 * Members taking TData use method syntax here and in EventCalendarCallbacks:
 * it is bivariant, which lets the context erase an instance's data type.
 *
 * Resolved configuration: every UseEventCalendarStateOptions field except the
 * controlled/uncontrolled state pairs, with defaults applied and i18n merged.
 * Read via ref semantics - callback identity changes never re-render the grid.
 */
interface EventCalendarSettings<
  TData extends object = DataObject,
> extends EventCalendarCallbacks<TData> {
  timeZone: string
  locale?: Locale
  weekStartsOn: WeekStartsOn
  views: CalendarView[]
  dayStartHour: number
  dayEndHour: number
  slotDuration: number
  snapDuration: number
  agendaDayCount: number
  fixedWeeks: boolean
  showOutsideDays: boolean
  i18n: EventCalendarI18nConfig
  resources: EventCalendarResource[]
  weekendDays: number[]
  activation?: Partial<EventCalendarActivationConfig>
  getEventPriority: (event: CalendarEvent<TData>) => number
  eventOrder: (
    a: EventCalendarOccurrence<TData>,
    b: EventCalendarOccurrence<TData>
  ) => number
  getOccurrences?: (
    event: CalendarEvent<TData>,
    range: EventCalendarDateRange,
    ctx: { timeZone: string }
  ) => Array<{ start: Date; end: Date }> | null
}

interface EventCalendarApi<TData extends object = DataObject> {
  next: () => void
  prev: () => void
  today: () => void
  goTo: (date: Date) => void
  setView: (view: CalendarView, opts?: { dayCount?: number }) => void
  setDayCount: (count: number) => void
  getEvents: () => CalendarEvent<TData>[]
  getEvent: (id: EventCalendarEventId) => CalendarEvent<TData> | undefined
  setEvents: (events: CalendarEvent<TData>[]) => void
  addEvent: (event: CalendarEvent<TData>) => void
  updateEvent: (
    id: EventCalendarEventId,
    patch: Partial<CalendarEvent<TData>>
  ) => void
  removeEvent: (id: EventCalendarEventId) => void
  getOccurrences: (
    range?: EventCalendarDateRange
  ) => EventCalendarOccurrence<TData>[]
  getOccurrencesForDay: (day: Date) => EventCalendarOccurrence<TData>[]
  findOverlapping: (candidate: {
    start: Date
    end: Date
    excludeEventId?: string
  }) => EventCalendarOccurrence<TData>[]
  select: (selection: Partial<EventCalendarSelection>) => void
  selectEvent: (key: string, opts?: { additive?: boolean }) => void
  clearSelection: () => void
  setInteractions: (patch: Partial<EventCalendarInteractions>) => void
  setViewSettings: (patch: EventCalendarViewSettings) => void
  getVisibleRange: () => EventCalendarDateRange
  getActiveRange: () => EventCalendarDateRange
  /** TZDate in the calendar's display time zone. */
  toZoned: (date: Date) => Date
  /** number = minutes from the zoned day start; no-op outside time-grid views. */
  scrollToTime: (time: Date | number) => void
}

/** The dates a commit wrote, after any onEventUpdate adjustment. */
type EventCalendarCommittedTiming = { start: Date; end: Date; allDay: boolean }

/** Cross-file plumbing for sibling view/interaction modules; not public API. */
interface EventCalendarInternals<TData extends object = DataObject> {
  getIndex: () => EventCalendarIndex<TData>
  setDrag: (drag: EventCalendarDragState<TData> | null) => void
  setSlotDraft: (draft: EventCalendarSlotDraft | null) => void
  registerScrollHandler: (
    handler: ((time: Date | number) => void) | null
  ) => void
  /** What it committed, so the drop is announced as stored; null = rejected. */
  applyProposedUpdate: (
    update: EventCalendarProposedUpdate<TData>,
    extraPatch?: Partial<CalendarEvent<TData>>
  ) => EventCalendarCommittedTiming | null
  getSettingsVersion: () => number
  /** The rendered calendar root element, or null before mount. */
  getRootEl: () => HTMLElement | null
  setRootEl: (el: HTMLElement | null) => void
}

interface EventCalendarInstance<TData extends object = DataObject> {
  getState: () => EventCalendarState<TData>
  subscribe: (listener: () => void) => () => void
  api: EventCalendarApi<TData>
  settings: EventCalendarSettings<TData>
  internals: EventCalendarInternals<TData>
}

type OptionKey = keyof UseEventCalendarStateOptions

/** The state pairs: resolveSettings keeps them out of the settings. */
const STATE_OPTION_KEYS: readonly OptionKey[] = [
  "events",
  "defaultEvents",
  "view",
  "defaultView",
  "date",
  "defaultDate",
  "dayCount",
  "defaultDayCount",
  "selection",
  "defaultSelection",
  "interactions",
  "defaultInteractions",
  "viewSettings",
  "defaultViewSettings",
  "loading",
]

function resolveSettings<TData extends object>(
  options: UseEventCalendarStateOptions<TData>,
  priorityEventOrder: PriorityEventOrder<TData>
): EventCalendarSettings<TData> {
  // strip state pairs; the rest flows into settings
  const rest = { ...options }
  for (const key of STATE_OPTION_KEYS) delete rest[key]
  const getEventPriority = options.getEventPriority ?? defaultEventPriority
  return {
    ...rest,
    timeZone:
      options.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale: options.locale,
    // locale-first default: a de/fr locale gets Monday weeks without also
    // having to set weekStartsOn; an explicit weekStartsOn always wins
    weekStartsOn:
      options.weekStartsOn ?? options.locale?.options?.weekStartsOn ?? 0,
    // the resource view only makes sense with resources configured
    views:
      options.views ?? (options.resources?.length ? ALL_VIEWS : BASE_VIEWS),
    dayStartHour: options.dayStartHour ?? 0,
    dayEndHour: options.dayEndHour ?? 24,
    slotDuration: options.slotDuration ?? 30,
    snapDuration: options.snapDuration ?? 15,
    agendaDayCount: options.agendaDayCount ?? 30,
    fixedWeeks: options.fixedWeeks ?? true,
    showOutsideDays: options.showOutsideDays ?? true,
    i18n: mergeEventCalendarI18n(options.i18n),
    resources: options.resources ?? EMPTY_RESOURCES,
    getEventPriority,
    eventOrder: options.eventOrder ?? priorityEventOrder(getEventPriority),
    getOccurrences: options.getOccurrences,
    weekendDays: options.weekendDays ?? DEFAULT_WEEKEND_DAYS,
    activation: options.activation,
  }
}

const warned = new Set<string>()
function warnOnce(key: string, message: string) {
  if (process.env.NODE_ENV !== "production" && !warned.has(key)) {
    warned.add(key)
    console.warn(`[event-calendar] ${message}`)
  }
}

/** The uncontrolled state the store owns. */
interface EventCalendarInternalState<TData extends object> {
  view: CalendarView
  date: Date | null
  client: boolean
  dayCount: number
  events: CalendarEvent<TData>[]
  selection: EventCalendarSelection
  interactions: EventCalendarInteractions
  viewSettings: EventCalendarViewSettings
  drag: EventCalendarDragState<TData> | null
  slotDraft: EventCalendarSlotDraft | null
}

interface EventCalendarStore<TData extends object> {
  instance: EventCalendarInstance<TData>
  setOptions: (next: UseEventCalendarStateOptions<TData>) => void
  /** Starts zoned dates once the clock may be read, opening on today when no
   * date is set. */
  openOnClient: () => void
  /** Notifies the subscribers of what setOptions and openOnClient changed. */
  flush: () => void
  emitRangeIfChanged: () => void
}

function createEventCalendarStore<TData extends object>(
  initial: UseEventCalendarStateOptions<TData>,
  isClient: boolean
): EventCalendarStore<TData> {
  let options = initial
  const priorityEventOrder = createPriorityEventOrder<TData>()
  let settings = resolveSettings(initial, priorityEventOrder)
  let settingsVersion = 0
  // setOptions and openOnClient run during render; flush notifies after commit.
  let notifyPending = false

  const listeners = new Set<() => void>()

  const resolveView = (view: CalendarView): CalendarView => {
    if (settings.views.includes(view)) return view
    const fallback = settings.views.at(0) ?? "month"
    warnOnce(
      `view-${view}`,
      `view "${view}" is not in views [${settings.views.join(", ")}]; falling back to "${fallback}".`
    )
    return fallback
  }

  const internal: EventCalendarInternalState<TData> = {
    view: resolveView(initial.view ?? initial.defaultView ?? "month"),
    // null on the server: it has no today to open on (openOnClient).
    date: initial.defaultDate ?? (isClient ? new Date() : null),
    client: isClient,
    dayCount: initial.defaultDayCount ?? 3,
    events: initial.defaultEvents ?? [],
    selection: initial.defaultSelection ?? EMPTY_SELECTION,
    interactions: { ...DEFAULT_INTERACTIONS, ...initial.defaultInteractions },
    viewSettings: initial.defaultViewSettings ?? {},
    drag: null,
    slotDraft: null,
  }

  let snapshot: EventCalendarState<TData> | null = null
  let indexCache: {
    events: CalendarEvent<TData>[]
    rangeKey: string
    timeZone: string
    weekStartsOn: WeekStartsOn
    eventOrder: EventCalendarSettings<TData>["eventOrder"]
    getOccurrences: EventCalendarSettings<TData>["getOccurrences"]
    index: EventCalendarIndex<TData>
  } | null = null
  // Second single-entry cache, for api.getOccurrences(range) outside the
  // visible range: that branch builds a throwaway index, so without it every
  // call hands back brand new occurrence OBJECTS and the identity-based
  // isEqual in useEventCalendarOccurrences can never settle - an unstable
  // getSnapshot is a hard render loop under useSyncExternalStore, not a slow
  // render.
  let rangeCache: {
    events: CalendarEvent<TData>[]
    rangeKey: string
    timeZone: string
    weekStartsOn: WeekStartsOn
    eventOrder: EventCalendarSettings<TData>["eventOrder"]
    getOccurrences: EventCalendarSettings<TData>["getOccurrences"]
    occurrences: EventCalendarOccurrence<TData>[]
  } | null = null
  let scrollHandler: ((time: Date | number) => void) | null = null
  // The rendered calendar root element, registered by the <EventCalendar> host.
  // The drag engine falls back to it to find day cells when a gesture starts
  // from a portaled surface (e.g. a chip inside the "+N more" popover), whose
  // DOM ancestors do not include the calendar.
  let rootEl: HTMLElement | null = null
  let lastEmittedRangeKey: string | null = null

  // Controlled interactions merge, cached on input identity: rebuilding the
  // merged object per snapshot would break Object.is for selector hooks.
  let interactionsCache: {
    input: Partial<EventCalendarInteractions>
    merged: EventCalendarInteractions
  } | null = null
  const mergedInteractions = (
    input: Partial<EventCalendarInteractions>
  ): EventCalendarInteractions => {
    if (interactionsCache?.input !== input) {
      interactionsCache = {
        input,
        merged: { ...DEFAULT_INTERACTIONS, ...input },
      }
    }
    return interactionsCache.merged
  }

  const invalidate = () => {
    snapshot = null
  }

  const notify = () => {
    listeners.forEach((listener) => listener())
    emitRangeIfChanged()
  }

  const getState = (): EventCalendarState<TData> => {
    if (snapshot) return snapshot
    const view = resolveView(options.view ?? internal.view)
    const known = options.date ?? internal.date
    const datePending = !internal.client
    const date = known ?? PENDING_DATE
    const dayCount = Math.max(1, options.dayCount ?? internal.dayCount)
    const { visibleRange, activeRange } = datePending
      ? { visibleRange: PENDING_RANGE, activeRange: PENDING_RANGE }
      : getViewDateRange(view, date, {
          timeZone: settings.timeZone,
          weekStartsOn: settings.weekStartsOn,
          dayCount,
          agendaDayCount: settings.agendaDayCount,
          fixedWeeks: settings.fixedWeeks,
        })
    snapshot = {
      view,
      date,
      datePending,
      dayCount,
      visibleRange,
      activeRange,
      events: options.events ?? internal.events,
      selection: options.selection ?? internal.selection,
      interactions: options.interactions
        ? mergedInteractions(options.interactions)
        : internal.interactions,
      loading: options.loading ?? false,
      drag: internal.drag,
      slotDraft: internal.slotDraft,
      viewSettings: options.viewSettings ?? internal.viewSettings,
    }
    return snapshot
  }

  const emitRangeIfChanged = () => {
    if (!settings.onRangeChange) return
    const state = getState()
    if (state.datePending) return
    const key = `${state.view}:${getRangeKey(state.visibleRange)}:${settings.timeZone}`
    if (key === lastEmittedRangeKey) return
    lastEmittedRangeKey = key
    settings.onRangeChange({
      range: state.visibleRange,
      activeRange: state.activeRange,
      view: state.view,
      date: state.date,
      timeZone: settings.timeZone,
    })
  }

  type ControlledKey =
    | "view"
    | "date"
    | "dayCount"
    | "events"
    | "selection"
    | "interactions"
    | "viewSettings"

  const setField = <K extends ControlledKey>(
    key: K,
    value: EventCalendarState<TData>[K]
  ) => {
    const controlled = options[key] !== undefined
    if (!controlled) {
      // The signature ties value to key; TypeScript cannot follow a generic key.
      const fields: Record<
        ControlledKey,
        EventCalendarState<TData>[ControlledKey] | null
      > = internal
      fields[key] = value
      invalidate()
    }
    const callbacks: {
      [P in ControlledKey]:
        | ((value: EventCalendarState<TData>[P]) => void)
        | undefined
    } = {
      view: settings.onViewChange,
      date: settings.onDateChange,
      dayCount: settings.onDayCountChange,
      events: settings.onEventsChange,
      selection: settings.onSelectionChange,
      interactions: settings.onInteractionsChange,
      viewSettings: settings.onViewSettingsChange,
    }
    callbacks[key]?.(value)
    if (!controlled) notify()
  }

  // An occurrence key encodes the start instant (id::startISO), so committing a
  // move re-keys the occurrence and a selection holding the old key would point
  // at nothing. Remapped in the same commit and emitted BEFORE the events write
  // so a controlled consumer applies the two in a consistent order.
  const remapSelectionKey = (
    id: EventCalendarEventId,
    oldKey: string,
    nextStart: Date
  ) => {
    const newKey = `${id}::${nextStart.toISOString()}`
    if (newKey === oldKey) return
    const selection = getState().selection
    if (!selection.eventKeys.includes(oldKey)) return
    setField("selection", {
      ...selection,
      eventKeys: selection.eventKeys.map((key) =>
        key === oldKey ? newKey : key
      ),
    })
  }

  // extraPatch: non-timing fields committed in the SAME write. Two sequential
  // setField("events") calls break controlled mode - the second one re-reads
  // the still-stale controlled array and its onEventsChange payload silently
  // reverts the timing change the first one emitted.
  const applyProposedUpdate = (
    update: EventCalendarProposedUpdate<TData>,
    extraPatch?: Partial<CalendarEvent<TData>>
  ): EventCalendarCommittedTiming | null => {
    const result = settings.onEventUpdate?.(update)
    if (result === false) return null
    const timing: EventCalendarCommittedTiming =
      result && result !== true
        ? {
            start: result.start ?? update.start,
            end: result.end ?? update.end,
            allDay: result.allDay ?? update.allDay,
          }
        : { start: update.start, end: update.end, allDay: update.allDay }
    const adjusted: Partial<CalendarEvent<TData>> = { ...timing }
    if (update.resourceId !== undefined) adjusted.resourceId = update.resourceId
    // the STORED event holds the pre-commit start, which is what the live
    // occurrence key was built from (update.event already carries the proposal
    // when the call comes from api.updateEvent)
    const stored = getState().events.find(
      (event) => event.id === update.event.id
    )
    const oldKey =
      update.occurrence?.key ??
      (stored ? `${stored.id}::${stored.start.toISOString()}` : null)
    if (oldKey) {
      remapSelectionKey(update.event.id, oldKey, timing.start)
    }
    const events = getState().events
    const next = events.map((event) =>
      event.id === update.event.id
        ? { ...event, ...extraPatch, ...adjusted }
        : event
    )
    setField("events", next)
    return timing
  }

  const getIndex = (): EventCalendarIndex<TData> => {
    const state = getState()
    const rangeKey = getRangeKey(state.visibleRange)
    if (
      indexCache &&
      indexCache.events === state.events &&
      indexCache.rangeKey === rangeKey &&
      indexCache.timeZone === settings.timeZone &&
      indexCache.weekStartsOn === settings.weekStartsOn &&
      indexCache.eventOrder === settings.eventOrder &&
      indexCache.getOccurrences === settings.getOccurrences
    ) {
      return indexCache.index
    }
    const index = buildEventIndex(state.events, state.visibleRange, {
      timeZone: settings.timeZone,
      weekStartsOn: settings.weekStartsOn,
      eventOrder: settings.eventOrder,
      getOccurrences: settings.getOccurrences,
    })
    indexCache = {
      events: state.events,
      rangeKey,
      timeZone: settings.timeZone,
      weekStartsOn: settings.weekStartsOn,
      eventOrder: settings.eventOrder,
      getOccurrences: settings.getOccurrences,
      index,
    }
    return index
  }

  const api: EventCalendarApi<TData> = {
    next() {
      const state = getState()
      setField(
        "date",
        stepDate(state.view, state.date, 1, {
          timeZone: settings.timeZone,
          dayCount: state.dayCount,
          agendaDayCount: settings.agendaDayCount,
        })
      )
    },
    prev() {
      const state = getState()
      setField(
        "date",
        stepDate(state.view, state.date, -1, {
          timeZone: settings.timeZone,
          dayCount: state.dayCount,
          agendaDayCount: settings.agendaDayCount,
        })
      )
    },
    today() {
      setField("date", new Date())
    },
    goTo(date) {
      setField("date", date)
    },
    setView(view, opts) {
      if (opts?.dayCount !== undefined) {
        setField("dayCount", Math.max(1, opts.dayCount))
      }
      setField("view", resolveView(view))
    },
    setDayCount(count) {
      setField("dayCount", Math.max(1, count))
    },
    getEvents() {
      return getState().events
    },
    getEvent(id) {
      return getState().events.find((event) => event.id === id)
    },
    setEvents(events) {
      setField("events", events)
    },
    addEvent(event) {
      setField("events", [...getState().events, event])
    },
    updateEvent(id, patch) {
      const event = api.getEvent(id)
      if (!event) return
      const merged = { ...event, ...patch }
      const timingChanged =
        patch.start !== undefined ||
        patch.end !== undefined ||
        patch.allDay !== undefined
      if (timingChanged && settings.onEventUpdate) {
        // single write: the non-timing rest rides along as extraPatch so
        // controlled mode sees one consistent onEventsChange payload
        const rest = { ...patch }
        delete rest.start
        delete rest.end
        delete rest.allDay
        applyProposedUpdate(
          {
            event: merged,
            occurrence: null,
            start: merged.start,
            end: merged.end,
            allDay: merged.allDay ?? false,
            source: "api",
          },
          rest
        )
        return
      }
      if (timingChanged) {
        remapSelectionKey(
          id,
          `${id}::${event.start.toISOString()}`,
          merged.start
        )
      }
      setField(
        "events",
        getState().events.map((e) => (e.id === id ? merged : e))
      )
    },
    removeEvent(id) {
      setField(
        "events",
        getState().events.filter((event) => event.id !== id)
      )
    },
    getOccurrences(range) {
      if (!range) return getIndex().occurrences
      const state = getState()
      const within =
        range.start >= state.visibleRange.start &&
        range.end <= state.visibleRange.end
      if (within) {
        return getIndex().occurrences.filter((occ) => eventsOverlap(occ, range))
      }
      const rangeKey = getRangeKey(range)
      if (
        rangeCache &&
        rangeCache.events === state.events &&
        rangeCache.rangeKey === rangeKey &&
        rangeCache.timeZone === settings.timeZone &&
        rangeCache.weekStartsOn === settings.weekStartsOn &&
        rangeCache.eventOrder === settings.eventOrder &&
        rangeCache.getOccurrences === settings.getOccurrences
      ) {
        return rangeCache.occurrences
      }
      const { occurrences } = buildEventIndex(state.events, range, {
        timeZone: settings.timeZone,
        weekStartsOn: settings.weekStartsOn,
        eventOrder: settings.eventOrder,
        getOccurrences: settings.getOccurrences,
      })
      rangeCache = {
        events: state.events,
        rangeKey,
        timeZone: settings.timeZone,
        weekStartsOn: settings.weekStartsOn,
        eventOrder: settings.eventOrder,
        getOccurrences: settings.getOccurrences,
        occurrences,
      }
      return occurrences
    },
    getOccurrencesForDay(day) {
      const bucket = getIndex().byDay.get(getDayKey(day, settings.timeZone))
      if (!bucket) return []
      const seen = new Set<string>()
      const result: EventCalendarOccurrence<TData>[] = []
      for (const seg of [...bucket.allDay, ...bucket.timed]) {
        if (seen.has(seg.occurrence.key)) continue
        seen.add(seg.occurrence.key)
        result.push(seg.occurrence)
      }
      return result
    },
    findOverlapping({ start, end, excludeEventId }) {
      return api
        .getOccurrences({ start, end })
        .filter((occ) => occ.eventId !== excludeEventId)
    },
    select(partial) {
      const current = getState().selection
      setField("selection", {
        eventKeys: partial.eventKeys ?? current.eventKeys,
        slot: partial.slot !== undefined ? partial.slot : current.slot,
      })
    },
    selectEvent(key, opts) {
      const current = getState().selection
      const eventKeys = opts?.additive
        ? current.eventKeys.includes(key)
          ? current.eventKeys.filter((k) => k !== key)
          : [...current.eventKeys, key]
        : [key]
      setField("selection", { ...current, eventKeys })
    },
    clearSelection() {
      setField("selection", EMPTY_SELECTION)
    },
    setInteractions(patch) {
      setField("interactions", { ...getState().interactions, ...patch })
    },
    setViewSettings(patch) {
      setField("viewSettings", { ...getState().viewSettings, ...patch })
    },
    getVisibleRange() {
      return getState().visibleRange
    },
    getActiveRange() {
      return getState().activeRange
    },
    toZoned(date) {
      return toZoned(date, settings.timeZone)
    },
    scrollToTime(time) {
      scrollHandler?.(time)
    },
  }

  const internals: EventCalendarInternals<TData> = {
    getIndex,
    setDrag(drag) {
      internal.drag = drag
      invalidate()
      notify()
    },
    setSlotDraft(draft) {
      internal.slotDraft = draft
      invalidate()
      notify()
    },
    registerScrollHandler(handler) {
      scrollHandler = handler
    },
    applyProposedUpdate,
    getSettingsVersion() {
      return settingsVersion
    },
    getRootEl() {
      return rootEl
    },
    setRootEl(el) {
      rootEl = el
    },
  }

  const instance: EventCalendarInstance<TData> = {
    getState,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    api,
    get settings() {
      return settings
    },
    internals,
  }

  const STATE_KEYS: readonly OptionKey[] = [
    "events",
    "view",
    "date",
    "dayCount",
    "selection",
    "interactions",
    "viewSettings",
    "loading",
  ]
  const SETTINGS_KEYS: readonly OptionKey[] = [
    "timeZone",
    "locale",
    "weekStartsOn",
    "views",
    "dayStartHour",
    "dayEndHour",
    "slotDuration",
    "snapDuration",
    "agendaDayCount",
    "fixedWeeks",
    "showOutsideDays",
    "i18n",
    "resources",
    "getEventPriority",
    "eventOrder",
    "getOccurrences",
    "weekendDays",
    "activation",
  ]

  return {
    instance,
    setOptions(next) {
      const prev = options
      options = next
      let changed = false
      for (const key of STATE_KEYS) {
        if (prev[key] !== next[key]) {
          changed = true
          break
        }
      }
      let settingsChanged = false
      for (const key of SETTINGS_KEYS) {
        if (prev[key] !== next[key]) {
          settingsChanged = true
          break
        }
      }
      settings = resolveSettings(next, priorityEventOrder)
      if (settingsChanged) {
        settingsVersion++
        changed = true
      }
      if (changed) {
        invalidate()
        notifyPending = true
      }
    },
    openOnClient() {
      if (internal.client) return
      internal.client = true
      internal.date ??= new Date()
      invalidate()
      notifyPending = true
    },
    flush() {
      if (!notifyPending) return
      notifyPending = false
      notify()
    },
    emitRangeIfChanged,
  }
}

/**
 * Headless root hook - the full calendar engine without any markup.
 * Pass the returned instance to <EventCalendar calendar={instance}> or drive
 * fully custom UI from instance.getState()/subscribe/api.
 */
function useEventCalendarState<TData extends object = DataObject>(
  options: UseEventCalendarStateOptions<TData> = {}
): EventCalendarInstance<TData> {
  // The server, and the hydration render after it, compute no zoned date (a
  // TZDate's constructor reads the clock): datePending. The first render that
  // may read it opens on the date, defaultDate or today.
  const isClient = useSyncExternalStore(subscribeToClock, onClient, onServer)
  const [store] = useState(() =>
    createEventCalendarStore<TData>(options, isClient)
  )
  store.setOptions(options)
  if (isClient) store.openOnClient()
  useLayoutEffect(() => {
    store.flush()
  })
  useEffect(() => {
    // once (the store never changes): onRangeChange fires for the initial range
    store.emitRangeIfChanged()
  }, [store])
  return store.instance
}

interface ZoneTicker {
  listeners: Set<() => void>
  timer?: ReturnType<typeof setTimeout>
}

/**
 * isToday is a wall-clock read, so no store write ever invalidates it and a
 * calendar left open overnight keeps highlighting yesterday. One timer per
 * display zone, armed for the next zoned midnight and re-armed on fire, wakes
 * every day-scoped hook exactly when the answer changes; an interval would
 * tick thousands of times a day to catch one transition.
 */
const midnightTicker = (() => {
  const zones = new Map<string, ZoneTicker>()

  const arm = (timeZone: string, entry: ZoneTicker) => {
    const now = new Date()
    const next = zonedStartOfDay(
      addDays(toZoned(now, timeZone), 1),
      timeZone
    ).getTime()
    entry.timer = setTimeout(
      () => {
        // re-armed before notifying, so a listener that unsubscribes here
        // clears the new timer instead of leaving it running
        arm(timeZone, entry)
        entry.listeners.forEach((listener) => listener())
      },
      Math.max(1000, next - now.getTime())
    )
  }

  return {
    subscribe(timeZone: string, listener: () => void) {
      let entry = zones.get(timeZone)
      if (!entry) {
        entry = { listeners: new Set() }
        zones.set(timeZone, entry)
        entry.listeners.add(listener)
        arm(timeZone, entry)
      } else {
        entry.listeners.add(listener)
      }
      const current = entry
      return () => {
        current.listeners.delete(listener)
        if (current.listeners.size > 0) return
        clearTimeout(current.timer)
        zones.delete(timeZone)
      }
    },
  }
})()

/**
 * Today's day key in `timeZone`, re-rendering the caller at the next midnight;
 * empty on the server, so no day is today there.
 * The clock is read in the snapshot, never in render: React Compiler caches a
 * render-time `new Date()`, so the wake-up re-rendered yesterday's answer.
 */
function useTodayKey(timeZone: string): string {
  const subscribe = useCallback(
    (listener: () => void) => midnightTicker.subscribe(timeZone, listener),
    [timeZone]
  )
  const getSnapshot = useCallback(
    () => getDayKey(new Date(), timeZone),
    [timeZone]
  )
  return useSyncExternalStore(subscribe, getSnapshot, noTodayKey)
}

/** Subscribes to settings changes only (version counter, not state). */
function useEventCalendarSettingsVersion<TData extends object>(
  instance: EventCalendarInstance<TData>
): number {
  return useSyncExternalStore(
    instance.subscribe,
    instance.internals.getSettingsVersion,
    instance.internals.getSettingsVersion
  )
}

const EventCalendarViewContext = createContext<{ view: CalendarView } | null>(
  null
)

/**
 * Per-element class hooks, cn()-merged AFTER the built-in classes (so tailwind
 * variants and ! overrides win). Metric CSS variables can ride on any parent
 * key, e.g. classNames.timeGrid: "[--ec-gutter-width:4.5rem]".
 */
interface EventCalendarClassNames {
  nav?: string
  toolbar?: string
  content?: string
  monthView?: string
  monthCell?: string
  timeGrid?: string
  timeGutter?: string
  dayColumn?: string
  allDaySection?: string
  agendaView?: string
  event?: string
  /** The styled hover tooltip popup (viewConfig.eventTooltip). */
  eventTooltip?: string
  moreIndicator?: string
  /** The "+N more" popover panel. Control the on-demand scroll cap through
   *  the CSS variable, e.g. "[--ec-more-max-height:20rem]". */
  morePopover?: string
  /** "+N more" popover day header row. */
  morePopoverHeader?: string
  // nav family (reachable without recomposing the default nav)
  navButton?: string
  title?: string
  navTooltip?: string
  viewSwitcherContent?: string
  viewSwitcherLabel?: string
  viewShortcut?: string
  datePickerContent?: string
  // month view
  monthHeader?: string
  monthDayHeader?: string
  monthBody?: string
  monthRow?: string
  weekNumber?: string
  monthBarOverlay?: string
  monthBar?: string
  monthCellContent?: string
  monthCellFooter?: string
  monthDayNumber?: string
  dayAddButton?: string
  // time grid / resource
  timeGridHeader?: string
  timeGutterLabel?: string
  allDayLabel?: string
  allDayCell?: string
  timedChip?: string
  resourceHeader?: string
  // interaction surfaces (shared by every view)
  dragGhost?: string
  dragCarry?: string
  dragCarryInvalid?: string
  dropHint?: string
  dropIndicator?: string
  slotDraft?: string
  resizeHandle?: string
  resizeGrip?: string
  // agenda
  noEvents?: string
  agendaDay?: string
  agendaDayHeader?: string
  agendaDayGutter?: string
  agendaDate?: string
  agendaDayToggle?: string
  agendaDayContent?: string
  agendaItem?: string
  agendaItemSurface?: string
  agendaItemToggle?: string
  agendaDaySummary?: string
  agendaSummaryDot?: string
}

interface EventCalendarRenderEventProps<TData extends object = DataObject> {
  occurrence: EventCalendarOccurrence<TData>
  segment: EventCalendarSegment<TData>
  view: CalendarView
  isDragging: boolean
  isSelected: boolean
}

/**
 * View-layer configuration: display props and render overrides. These live on
 * <EventCalendar> (and per-view components), never in the headless options.
 * Members taking TData use method syntax (bivariant), so the context can erase
 * an instance's data type.
 */
interface EventCalendarViewConfig<TData extends object = DataObject> {
  scrollToHour: number
  nowIndicator: boolean
  /**
   * Grid interval in minutes for the time-based views (day, week, N-days,
   * time grid): gutter slots and gridlines follow it. Also accepted as a
   * prop on each view component.
   */
  interval: number
  maxEventsPerCell: number | "auto"
  showWeekNumbers: boolean
  enableShortcuts: boolean
  shortcutsScope: "focus-within" | "global"
  /**
   * "contained" (default): the calendar fills its container and views scroll
   * internally. "page": content flows with the document, the page scrolls,
   * and day headers stick below `--ec-sticky-offset` (default 0px).
   */
  scrollMode: "contained" | "page"
  /** Stick the default nav to the top while the page scrolls. */
  stickyNav: boolean
  /**
   * Custom per-day indication (light background classes work in both themes,
   * e.g. "bg-amber-500/10"). Applied to month cells, time-grid day columns,
   * and all-day cells; content stays readable on top of it.
   */
  dayClassName?: (day: Date) => string | undefined
  /**
   * Extra classes for the CURRENT day, appended after the built-in highlight
   * (primary-tinted background + accent top border) on month cells, time-grid
   * day columns, and day headers.
   */
  todayClassName?: string
  /**
   * Show a hover "+" add affordance on month cells next to the day number.
   * It fires the same onSlotClick as clicking the day. Calendar-level config
   * (consistent affordance, wired to the create flow); use renderMonthCell
   * when a fully custom cell is needed instead.
   */
  showDayAddButton: boolean
  /**
   * Scroll implementation for every internally scrolling surface (time grid,
   * agenda, time-grid resources, month "+N more" popover):
   * "custom" (default, shadcn ScrollArea) or "native" (browser scrollbars
   * via overflow auto).
   */
  scrollbars: "custom" | "native"
  /** Nav button variant; all nav buttons follow it. Default "ghost". */
  navButtonVariant: "ghost" | "outline" | "secondary" | "default"
  /** Nav button size; icon buttons use the icon twin. Default "sm". */
  navButtonSize: "sm" | "default"
  /**
   * Off-day (non-working day) marking. true = weekends with a muted
   * background; a config object customizes weekdays, explicit dates, a
   * predicate, and the marker class. Marked cells carry data-off.
   */
  offDays?: boolean | EventCalendarOffDaysConfig
  classNames?: EventCalendarClassNames
  components?: Partial<Record<CalendarView, ComponentType>>
  renderEvent?: (props: EventCalendarRenderEventProps<TData>) => ReactNode
  renderAgendaEvent?: (props: EventCalendarRenderEventProps<TData>) => ReactNode
  /**
   * Content for the styled hover tooltip (viewConfig.eventTooltip). Return a
   * falsy value (null / undefined, or the `false` a `cond && <node>` yields)
   * to fall back to the default label (title + time); `label` itself is
   * undefined when a consumer i18n.formatEventLabel opts out.
   */
  renderEventTooltip?: (props: {
    occurrence: EventCalendarOccurrence<TData>
    segment: EventCalendarSegment<TData>
    view: CalendarView
    label: string | undefined
  }) => ReactNode
  renderDragPreview?: (props: {
    drag: EventCalendarDragState<TData>
  }) => ReactNode
  renderMonthCell?: (props: {
    day: Date
    segments: EventCalendarDayBucket<TData>
    isToday: boolean
    isOutside: boolean
    overflowCount: number
    defaultContent: ReactNode
  }) => ReactNode
  /**
   * Time-grid business-logic layer, rendered pointer-events-none BEHIND event
   * segments in each day column. Position overlays with
   * top/height: calc(var(--ec-hour-height) * minutes / 60).
   */
  renderDayColumnBackground?: (props: {
    day: Date
    boundsStartMin: number
    boundsEndMin: number
    totalMinutes: number
  }) => ReactNode
  renderDayHeader?: (props: {
    day: Date
    view: CalendarView
    isToday: boolean
  }) => ReactNode
  renderTimeGutterSlot?: (props: {
    time: Date
    hour: number
    minute: number
  }) => ReactNode
  renderAllDaySection?: (props: {
    days: Date[]
    segments: EventCalendarSegment<TData>[]
  }) => ReactNode
  renderMoreIndicator?: (props: {
    day: Date
    count: number
    segments: EventCalendarSegment<TData>[]
  }) => ReactNode
  /**
   * Replaces the ENTIRE body of the built-in "+N more" popover (header +
   * chip list) while keeping its trigger and positioning; `close` dismisses
   * it. For a fully custom surface, return false from onMoreClick instead
   * and open your own UI.
   */
  renderMoreContent?: (props: {
    day: Date
    segments: EventCalendarSegment<TData>[]
    close: () => void
  }) => ReactNode
  /**
   * Agenda-only expandable details. When it returns a node for an occurrence,
   * the agenda row gains an expand/collapse toggle revealing the details
   * below the chip (the calendar itself never knows the consumer's fields).
   */
  renderAgendaEventDetails?: (
    occurrence: EventCalendarOccurrence<TData>
  ) => ReactNode
  renderNowIndicator?: (props: { time: Date }) => ReactNode
  renderNoEvents?: () => ReactNode
  /** Resource column header cell content; default is resource.title. */
  renderResourceHeader?: (props: {
    resource: EventCalendarResource
  }) => ReactNode
  /** Agenda date gutter (day badge + weekday + collapse toggle). */
  renderAgendaDayHeader?: (props: {
    day: Date
    collapsed: boolean
    count: number
    toggle: () => void
    defaultContent: ReactNode
  }) => ReactNode
  /** Collapsed agenda day summary row content. */
  renderAgendaDaySummary?: (props: {
    day: Date
    occurrences: EventCalendarOccurrence<TData>[]
    count: number
    expand: () => void
    defaultContent: ReactNode
  }) => ReactNode
  /**
   * N-day presets offered by the view switcher when the "days" view is
   * enabled. @default [5]
   */
  dayCountPresets: number[]
  /**
   * Nav tooltips: false disables them all; an object tunes placement and
   * timings. @default { side: "bottom", delay: 600, closeDelay: 0, timeout: 300 }
   */
  navTooltips?:
    | false
    | {
        side?: "top" | "bottom" | "left" | "right"
        delay?: number
        closeDelay?: number
        timeout?: number
      }
  /**
   * Styled tooltip on event hover / keyboard focus. `false` (default) keeps
   * only the native title attribute; `true` shows the standard Tooltip with
   * the event label; an object also tunes the side and open delay. Content is
   * overridable with renderEventTooltip. @default false
   */
  eventTooltip?:
    | boolean
    | {
        side?: "top" | "bottom" | "left" | "right"
        delay?: number
      }
  /**
   * Timed events shorter than this render the compact single-row chip layout.
   * @default 45
   */
  compactEventMinutes: number
  /** "+N more" popover alignment against its trigger. @default "start" */
  morePopoverAlign: "start" | "center" | "end"
  /** Now-indicator refresh cadence in milliseconds. @default 30000 */
  nowIndicatorInterval: number
  /** Max color dots in a collapsed agenda day summary. @default 6 */
  agendaSummaryMaxDots: number
}

const DEFAULT_VIEW_CONFIG: EventCalendarViewConfig<object> = {
  scrollToHour: 7,
  nowIndicator: true,
  interval: 60,
  maxEventsPerCell: "auto",
  showWeekNumbers: false,
  enableShortcuts: true,
  shortcutsScope: "focus-within",
  scrollMode: "contained",
  stickyNav: false,
  showDayAddButton: false,
  scrollbars: "custom",
  navButtonVariant: "ghost",
  navButtonSize: "sm",
  dayCountPresets: [5],
  eventTooltip: false,
  compactEventMinutes: 45,
  morePopoverAlign: "start",
  nowIndicatorInterval: 30_000,
  agendaSummaryMaxDots: 6,
}

const VIEW_CONFIG_KEYS: Array<keyof EventCalendarViewConfig> = [
  "scrollToHour",
  "nowIndicator",
  "interval",
  "maxEventsPerCell",
  "showWeekNumbers",
  "enableShortcuts",
  "shortcutsScope",
  "scrollMode",
  "stickyNav",
  "dayClassName",
  "todayClassName",
  "showDayAddButton",
  "scrollbars",
  "navButtonVariant",
  "navButtonSize",
  "offDays",
  "classNames",
  "components",
  "renderEvent",
  "renderAgendaEvent",
  "renderEventTooltip",
  "renderDragPreview",
  "renderMonthCell",
  "renderDayColumnBackground",
  "renderDayHeader",
  "renderTimeGutterSlot",
  "renderAllDaySection",
  "renderMoreIndicator",
  "renderMoreContent",
  "renderNowIndicator",
  "renderNoEvents",
  "renderAgendaEventDetails",
  "renderResourceHeader",
  "renderAgendaDayHeader",
  "renderAgendaDaySummary",
  "dayCountPresets",
  "navTooltips",
  "eventTooltip",
  "compactEventMinutes",
  "morePopoverAlign",
  "nowIndicatorInterval",
  "agendaSummaryMaxDots",
]

/** The rendering view of the nearest view component ("month", "week", ...). */
function useEventCalendarViewContext(): { view: CalendarView } {
  const ctx = useContext(EventCalendarViewContext)
  if (!ctx) {
    throw new Error(
      "useEventCalendarViewContext must be used inside a calendar view"
    )
  }
  return ctx
}

interface EventCalendarProps<TData extends object = DataObject>
  extends
    UseEventCalendarStateOptions<TData>,
    Partial<EventCalendarViewConfig<TData>>,
    Omit<useRender.ComponentProps<"div">, "children" | "defaultValue"> {
  /** Adopt a hoisted useEventCalendarState instance; option props are then ignored. */
  calendar?: EventCalendarInstance<TData>
  /** Imperative escape hatch usable from outside the tree. */
  apiRef?: RefObject<EventCalendarApi<TData> | null>
  children?: ReactNode
}

const OPTION_KEYS: Array<keyof UseEventCalendarStateOptions> = [
  "events",
  "defaultEvents",
  "view",
  "defaultView",
  "date",
  "defaultDate",
  "dayCount",
  "defaultDayCount",
  "selection",
  "defaultSelection",
  "interactions",
  "defaultInteractions",
  "viewSettings",
  "defaultViewSettings",
  "loading",
  "views",
  "timeZone",
  "locale",
  "weekStartsOn",
  "dayStartHour",
  "dayEndHour",
  "slotDuration",
  "snapDuration",
  "agendaDayCount",
  "fixedWeeks",
  "showOutsideDays",
  "i18n",
  "resources",
  "getEventPriority",
  "eventOrder",
  "getOccurrences",
  "weekendDays",
  "activation",
  "onEventClick",
  "onEventDoubleClick",
  "onEventUpdate",
  "canDropEvent",
  "onDragBlocked",
  "onSlotClick",
  "onSelectSlot",
  "canSelectSlot",
  "onRangeChange",
  "onViewChange",
  "onDateChange",
  "onDayCountChange",
  "onSelectionChange",
  "onInteractionsChange",
  "onViewSettingsChange",
  "onEventsChange",
  "onMoreClick",
]

/** Everything the root splits between the engine, the views and the DOM. */
type EventCalendarSplitProps<TData extends object> =
  UseEventCalendarStateOptions<TData> &
    Partial<EventCalendarViewConfig<TData>> &
    useRender.ComponentProps<"div">

/** Keeps the key and value types tied while copying between same-shaped bags. */
function copyProp<T extends object, K extends keyof T>(
  from: T,
  to: T,
  key: K
): void {
  to[key] = from[key]
}

function splitOptions<TData extends object>(
  props: EventCalendarSplitProps<TData>
): {
  options: UseEventCalendarStateOptions<TData>
  viewConfig: EventCalendarViewConfig<TData>
  rest: useRender.ComponentProps<"div">
} {
  const options: UseEventCalendarStateOptions<TData> = {}
  const viewConfig: EventCalendarViewConfig<TData> = { ...DEFAULT_VIEW_CONFIG }
  const rest = { ...props }
  for (const key of OPTION_KEYS) {
    if (Object.hasOwn(props, key)) copyProp(props, options, key)
    delete rest[key]
  }
  for (const key of VIEW_CONFIG_KEYS) {
    if (props[key] !== undefined) {
      copyProp<Partial<EventCalendarViewConfig<TData>>, typeof key>(
        props,
        viewConfig,
        key
      )
    }
    delete rest[key]
  }
  return { options, viewConfig, rest }
}

interface UseEventCalendarSelectorOptions<TData extends object, TSelected> {
  calendar?: EventCalendarInstance<TData>
  isEqual?: (a: TSelected, b: TSelected) => boolean
}

interface EventCalendarViewResult {
  view: CalendarView
  dayCount: number
  /** The resolved `views` option from settings. */
  availableViews: CalendarView[]
  setView: (view: CalendarView, opts?: { dayCount?: number }) => void
}

interface EventCalendarNavigationResult {
  date: Date
  /** i18n.functions.formatTitle output for the current view; empty while the date is pending. */
  title: string
  visibleRange: EventCalendarDateRange
  activeRange: EventCalendarDateRange
  next: () => void
  prev: () => void
  today: () => void
  goTo: (date: Date) => void
  /** True when the anchor period contains now in the display time zone. */
  isToday: boolean
}

interface EventCalendarSelectionResult {
  selection: EventCalendarSelection
  select: (selection: Partial<EventCalendarSelection>) => void
  selectEvent: (key: string, opts?: { additive?: boolean }) => void
  clearSelection: () => void
}

interface EventCalendarInteractionsResult {
  interactions: EventCalendarInteractions
  setInteractions: (patch: Partial<EventCalendarInteractions>) => void
}

interface EventCalendarViewSettingsResult {
  viewSettings: EventCalendarViewSettings
  setViewSettings: (patch: EventCalendarViewSettings) => void
  effective: Required<EventCalendarViewSettings>
}

/** The contexts, provider and hooks of one calendar data type. */
interface EventCalendarCore<TData extends object> {
  EventCalendar: (props: EventCalendarProps<TData>) => ReactElement
  EventCalendarContext: Context<EventCalendarInstance<TData> | null>
  EventCalendarViewConfigContext: Context<EventCalendarViewConfig<TData>>
  useEventCalendar: () => EventCalendarInstance<TData>
  useEventCalendarState: (
    options?: UseEventCalendarStateOptions<TData>
  ) => EventCalendarInstance<TData>
  useEventCalendarSelector: <TSelected = DataValue>(
    selector: (state: EventCalendarState<TData>) => TSelected,
    options?: UseEventCalendarSelectorOptions<TData, TSelected>
  ) => TSelected
  useEventCalendarView: () => EventCalendarViewResult
  useEventCalendarNavigation: () => EventCalendarNavigationResult
  useEventCalendarSelection: () => EventCalendarSelectionResult
  useEventCalendarInteractions: () => EventCalendarInteractionsResult
  useEventCalendarOccurrences: (
    range?: EventCalendarDateRange
  ) => EventCalendarOccurrence<TData>[]
  useEventCalendarDay: (day: Date) => {
    segments: EventCalendarDayBucket<TData>
    isToday: boolean
    isOutside: boolean
  }
  useEventCalendarWeek: (day: Date) => {
    bars: EventCalendarSegment<TData>[]
    laneCount: number
    rowStart: Date | null
  }
  useEventCalendarViewSettings: () => EventCalendarViewSettingsResult
  useEventCalendarSettings: () => EventCalendarSettings<TData>
  useEventCalendarViewConfig: () => EventCalendarViewConfig<TData>
}

/**
 * Builds the calendar root and hooks for one event data type. Call it at module
 * level: each call makes new contexts and new components.
 */
function createEventCalendarCore<
  TData extends object,
>(): EventCalendarCore<TData> {
  // The contexts belong to one data type, so nothing put into them is widened.
  const EventCalendarContext =
    createContext<EventCalendarInstance<TData> | null>(null)

  /** The stable calendar instance; throws outside <EventCalendar>. */
  function useEventCalendar(): EventCalendarInstance<TData> {
    const instance = useContext(EventCalendarContext)
    if (!instance) {
      throw new Error("useEventCalendar must be used within <EventCalendar>")
    }
    return instance
  }

  /** Fine-grained subscription with equality memoization (Object.is default). */
  function useEventCalendarSelector<TSelected = DataValue>(
    selector: (state: EventCalendarState<TData>) => TSelected,
    options?: UseEventCalendarSelectorOptions<TData, TSelected>
  ): TSelected {
    const contextInstance = useContext(EventCalendarContext)
    const instance = options?.calendar ?? contextInstance
    if (!instance) {
      throw new Error(
        "useEventCalendarSelector needs an <EventCalendar> ancestor or an explicit `calendar` option"
      )
    }
    const isEqual = options?.isEqual ?? Object.is
    const lastRef = useRef<{ value: TSelected } | null>(null)

    const getSnapshot = () => {
      const next = selector(instance.getState())
      if (lastRef.current && isEqual(lastRef.current.value, next)) {
        return lastRef.current.value
      }
      lastRef.current = { value: next }
      return next
    }

    return useSyncExternalStore(instance.subscribe, getSnapshot, getSnapshot)
  }

  function useEventCalendarView(): EventCalendarViewResult {
    const instance = useEventCalendar()
    const view = useEventCalendarSelector((state) => state.view)
    const dayCount = useEventCalendarSelector((state) => state.dayCount)
    useEventCalendarSettingsVersion(instance)
    return {
      view,
      dayCount,
      availableViews: instance.settings.views,
      setView: instance.api.setView,
    }
  }

  function useEventCalendarNavigation(): EventCalendarNavigationResult {
    const instance = useEventCalendar()
    const { settings } = instance
    const slice = useEventCalendarSelector(
      (state) => ({
        date: state.date,
        datePending: state.datePending,
        view: state.view,
        visibleRange: state.visibleRange,
        activeRange: state.activeRange,
      }),
      {
        isEqual: (a, b) =>
          a.date.getTime() === b.date.getTime() &&
          a.datePending === b.datePending &&
          a.view === b.view &&
          getRangeKey(a.visibleRange) === getRangeKey(b.visibleRange),
      }
    )
    useEventCalendarSettingsVersion(instance)
    // The key only wakes this hook at midnight. The range test reads the clock
    // in a snapshot, which runs on every render whether compiled or not.
    useTodayKey(settings.timeZone)
    const isToday = useSyncExternalStore(
      instance.subscribe,
      () => {
        const { activeRange } = instance.getState()
        const now = new Date()
        return now >= activeRange.start && now < activeRange.end
      },
      onServer
    )
    return {
      date: slice.date,
      title: slice.datePending
        ? ""
        : settings.i18n.functions.formatTitle(slice.view, {
            date: toZoned(slice.date, settings.timeZone),
            activeRange: slice.activeRange,
            visibleRange: slice.visibleRange,
            locale: settings.locale,
          }),
      visibleRange: slice.visibleRange,
      activeRange: slice.activeRange,
      next: instance.api.next,
      prev: instance.api.prev,
      today: instance.api.today,
      goTo: instance.api.goTo,
      isToday,
    }
  }

  function useEventCalendarSelection(): EventCalendarSelectionResult {
    const instance = useEventCalendar()
    const selection = useEventCalendarSelector((state) => state.selection)
    return {
      selection,
      select: instance.api.select,
      selectEvent: instance.api.selectEvent,
      clearSelection: instance.api.clearSelection,
    }
  }

  function useEventCalendarInteractions(): EventCalendarInteractionsResult {
    const instance = useEventCalendar()
    const interactions = useEventCalendarSelector((state) => state.interactions)
    return { interactions, setInteractions: instance.api.setInteractions }
  }

  /** Expanded, sorted occurrences; defaults to the visible range. */
  function useEventCalendarOccurrences(
    range?: EventCalendarDateRange
  ): EventCalendarOccurrence<TData>[] {
    const instance = useEventCalendar()
    return useEventCalendarSelector<EventCalendarOccurrence<TData>[]>(
      () => instance.api.getOccurrences(range),
      {
        calendar: instance,
        // element identity, not keys: keys encode id+start only, so an end-only
        // resize or a title/color/data edit would never invalidate a key-based
        // memo. The index rebuilds occurrence objects precisely when events
        // change, so identity is the correct (and cheapest) change signal.
        isEqual: (a, b) =>
          a === b ||
          (a.length === b.length && a.every((occ, i) => occ === b[i])),
      }
    )
  }

  /** Per-cell subscription: only cells whose segments changed re-render. */
  function useEventCalendarDay(day: Date): {
    segments: EventCalendarDayBucket<TData>
    isToday: boolean
    isOutside: boolean
  } {
    const instance = useEventCalendar()
    const { timeZone } = instance.settings
    const dayKey = getDayKey(day, timeZone)

    const bucket = useEventCalendarSelector<EventCalendarDayBucket<TData>>(
      () =>
        instance.internals.getIndex().byDay.get(dayKey) ?? {
          allDay: [],
          timed: [],
        },
      {
        calendar: instance,
        // Element identity, not a content key: an occurrence key encodes
        // id+start only, so a title/color/data edit produced an identical key
        // and this cell kept serving its STALE segments. Buckets come straight
        // out of the memoized index, which rebuilds precisely when events
        // change, so identity is both correct and the cheapest signal.
        isEqual: (a, b) =>
          a === b ||
          (a.allDay.length === b.allDay.length &&
            a.timed.length === b.timed.length &&
            a.allDay.every((segment, i) => segment === b.allDay[i]) &&
            a.timed.every((segment, i) => segment === b.timed[i])),
      }
    )
    const activeRange = useEventCalendarSelector<EventCalendarDateRange>(
      (state) => state.activeRange,
      {
        calendar: instance,
        isEqual: (a, b) => getRangeKey(a) === getRangeKey(b),
      }
    )
    const todayKey = useTodayKey(timeZone)
    const dayStart = zonedStartOfDay(day, timeZone)
    return {
      segments: bucket,
      isToday: todayKey === dayKey,
      isOutside: dayStart < activeRange.start || dayStart >= activeRange.end,
    }
  }

  /**
   * Per-week-row subscription for the month view: the laned multi-day/all-day
   * bar segments (one per occurrence per row, colStart/colSpan/lane set) that
   * render as continuous cross-day bars. `laneCount` is the row's bar height.
   * Matched by CONTAINMENT - any day inside the row resolves it - so a
   * weekends-hidden month (first visible day Monday) still finds its row;
   * `rowStart` returns the row's TRUE start for colStart/colSpan day math.
   */
  function useEventCalendarWeek(day: Date): {
    bars: EventCalendarSegment<TData>[]
    laneCount: number
    rowStart: Date | null
  } {
    const instance = useEventCalendar()
    const { timeZone } = instance.settings
    const dayStartMs = zonedStartOfDay(day, timeZone).getTime()

    const row = useEventCalendarSelector<{
      bars: EventCalendarSegment<TData>[]
      rowStart: Date | null
    }>(
      () => {
        const index = instance.internals.getIndex()
        const match = index.weekRows.find((r) => {
          const startMs = zonedStartOfDay(r.rowStart, timeZone).getTime()
          // calendar-aware row end: a fixed 168h window would let the first
          // day AFTER a spring-forward week (167h long) match the wrong row
          const endMs = zonedStartOfDay(
            addDays(toZoned(r.rowStart, timeZone), 7),
            timeZone
          ).getTime()
          return dayStartMs >= startMs && dayStartMs < endMs
        })
        return {
          bars: match?.bars ?? [],
          rowStart: match?.rowStart ?? null,
        }
      },
      {
        calendar: instance,
        // Same reasoning as the day bucket above: `bars` is the array held by
        // the memoized index, so element identity catches content edits that a
        // key built from id+start could never see.
        isEqual: (a, b) =>
          (a.rowStart?.getTime() ?? 0) === (b.rowStart?.getTime() ?? 0) &&
          (a.bars === b.bars ||
            (a.bars.length === b.bars.length &&
              a.bars.every((segment, i) => segment === b.bars[i]))),
      }
    )
    // lanes are packed from 0 without gaps, so their number is the row's height
    const laneCount = new Set(row.bars.map((segment) => segment.lane)).size
    return { bars: row.bars, laneCount, rowStart: row.rowStart }
  }

  /**
   * User view settings (weekends, week numbers, now line, off days, schedule
   * hint) + the effective values after falling back to the root view-config
   * props. Drives the nav submenu; fully controllable from outside via
   * `viewSettings`/`onViewSettingsChange` or api.setViewSettings.
   */
  function useEventCalendarViewSettings(): EventCalendarViewSettingsResult {
    const instance = useEventCalendar()
    const viewConfig = useEventCalendarViewConfig()
    const viewSettings = useEventCalendarSelector((state) => state.viewSettings)
    return {
      viewSettings,
      setViewSettings: instance.api.setViewSettings,
      effective: {
        weekends: viewSettings.weekends ?? true,
        weekNumbers: viewSettings.weekNumbers ?? viewConfig.showWeekNumbers,
        nowIndicator: viewSettings.nowIndicator ?? viewConfig.nowIndicator,
        offDays:
          viewSettings.offDays ??
          (viewConfig.offDays !== undefined && viewConfig.offDays !== false),
      },
    }
  }

  /** Resolved settings incl. merged i18n; re-renders only when settings change. */
  function useEventCalendarSettings(): EventCalendarSettings<TData> {
    const instance = useEventCalendar()
    useEventCalendarSettingsVersion(instance)
    return instance.settings
  }

  const EventCalendarViewConfigContext =
    createContext<EventCalendarViewConfig<TData>>(DEFAULT_VIEW_CONFIG)

  /** Root-level display props + render overrides, for view components. */
  function useEventCalendarViewConfig(): EventCalendarViewConfig<TData> {
    return useContext(EventCalendarViewConfigContext)
  }

  /**
   * Root provider + container. Composition contract:
   * <EventCalendar><EventCalendarNav/><EventCalendarToolbar/><EventCalendarContent/></EventCalendar>
   */
  function EventCalendar({
    calendar,
    apiRef,
    className,
    render,
    children,
    ...props
  }: EventCalendarProps<TData>): ReactElement {
    const { options, viewConfig, rest } = splitOptions<TData>(props)

    if (calendar && Object.keys(options).length > 0) {
      warnOnce(
        "calendar-and-options",
        "both `calendar` and option props were passed; option props are ignored when adopting an instance."
      )
    }

    const own = useEventCalendarState<TData>(calendar ? {} : options)
    const instance = calendar ?? own

    useEffect(() => {
      if (apiRef) apiRef.current = instance.api
    }, [apiRef, instance])

    // Register the root element so the drag engine can find day cells even when a
    // gesture starts from a portaled surface (the "+N more" popover).
    const registerRoot = useCallback(
      (el: HTMLElement | null) => instance.internals.setRootEl(el),
      [instance]
    )

    const defaultProps = {
      "data-slot": "event-calendar",
      ref: registerRoot,
      // text-xs is the calendar-wide default type size; because it sits before
      // `className`, a consumer can override the whole scale with e.g.
      // <EventCalendar className="text-sm"> and every inheriting element follows.
      // Inner elements omit their own text-size so they cascade from here (the
      // few portaled surfaces - "+N more" popover, drag carry clone - pin the
      // size explicitly since DOM inheritance does not cross a portal).
      className: cn("flex min-h-0 min-w-0 flex-col text-xs", className),
      children: (
        <>
          {children}
          <div
            data-slot="event-calendar-announcer"
            aria-live="polite"
            className="sr-only"
          />
        </>
      ),
    }

    return (
      <EventCalendarContext.Provider value={instance}>
        <EventCalendarViewConfigContext.Provider value={viewConfig}>
          {useRender({
            defaultTagName: "div",
            render,
            props: mergeProps<"div">(defaultProps, rest),
          })}
        </EventCalendarViewConfigContext.Provider>
      </EventCalendarContext.Provider>
    )
  }

  return {
    EventCalendar,
    EventCalendarContext,
    EventCalendarViewConfigContext,
    useEventCalendar,
    useEventCalendarState: useEventCalendarState<TData>,
    useEventCalendarSelector,
    useEventCalendarView,
    useEventCalendarNavigation,
    useEventCalendarSelection,
    useEventCalendarInteractions,
    useEventCalendarOccurrences,
    useEventCalendarDay,
    useEventCalendarWeek,
    useEventCalendarViewSettings,
    useEventCalendarSettings,
    useEventCalendarViewConfig,
  }
}

/** The calendar for loosely typed data; the exports below are bound to it. */
const defaultEventCalendarCore = createEventCalendarCore<DataObject>()
const {
  EventCalendar,
  EventCalendarContext,
  EventCalendarViewConfigContext,
  useEventCalendar,
  useEventCalendarSelector,
  useEventCalendarView,
  useEventCalendarNavigation,
  useEventCalendarSelection,
  useEventCalendarInteractions,
  useEventCalendarOccurrences,
  useEventCalendarDay,
  useEventCalendarWeek,
  useEventCalendarViewSettings,
  useEventCalendarSettings,
  useEventCalendarViewConfig,
} = defaultEventCalendarCore

export {
  createEventCalendarCore,
  defaultEventCalendarCore,
  ALL_VIEWS,
  BASE_VIEWS,
  DEFAULT_VIEW_CONFIG,
  EventCalendar,
  EventCalendarContext,
  EventCalendarViewConfigContext,
  EventCalendarViewContext,
  useEventCalendar,
  useEventCalendarDay,
  useEventCalendarWeek,
  useEventCalendarInteractions,
  useEventCalendarNavigation,
  useEventCalendarOccurrences,
  useEventCalendarSelection,
  useEventCalendarSelector,
  useEventCalendarSettings,
  useEventCalendarSettingsVersion,
  useEventCalendarState,
  useEventCalendarView,
  useEventCalendarViewConfig,
  useEventCalendarViewContext,
  useEventCalendarViewSettings,
}
export type {
  EventCalendarCore,
  EventCalendarActivationConfig,
  EventCalendarApi,
  EventCalendarCallbacks,
  EventCalendarClassNames,
  EventCalendarInstance,
  EventCalendarInternals,
  EventCalendarProps,
  EventCalendarRenderEventProps,
  EventCalendarSettings,
  EventCalendarViewConfig,
  UseEventCalendarStateOptions,
}
