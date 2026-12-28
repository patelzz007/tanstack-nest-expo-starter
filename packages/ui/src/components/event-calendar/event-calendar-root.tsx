"use client";

// The event calendar's root without the typed wrapper. It
// composes the model hooks (`event-calendar-root-model.ts`) and the wiring hooks (`event-calendar-root-wiring.ts`)
// and provides the five contexts every part reads.
//
// **Design:** composition over one large function; the root keeps only the display state (the live drag, the slot
// draft and the announcement) and the host element.

import { assignRef } from "@repo/ui/lib/core/merge-refs";
import { cn } from "@repo/ui/lib/utils";
import * as React from "react";

import {
  EventCalendarClockContext,
  EventCalendarContext,
  EventCalendarDragContext,
  EventCalendarDraggingKeyContext,
  EventCalendarViewConfigContext,
  eventCalendarVariants,
  type EventCalendarContextValue,
  type EventCalendarDragContextValue,
  type EventCalendarHostProps,
  type EventCalendarOptions,
  type EventCalendarRootProps,
} from "./event-calendar-contract";
import {
  nowIntervalOf,
  useCalendarApi,
  useCalendarClock,
  useCalendarModel,
  useCalendarSettings,
} from "./event-calendar-root-model";
import {
  useCalendarInternals,
  useCalendarViewConfig,
  useRangeChangeReport,
  useViewShortcuts,
} from "./event-calendar-root-wiring";
import type { EventCalendarDragState, EventCalendarSlotDraft } from "./event-calendar-types";

/** The root's props without the calendar's options and callbacks. */
type WithoutOptions = Omit<EventCalendarRootProps, keyof EventCalendarOptions | "onEventCommit" | "disabled">;

/** The props without the calendar's options and callbacks (the destructured names are dropped, the rest kept). */
function withoutOptions(props: EventCalendarRootProps): WithoutOptions {
  const {
    events: _events,
    view: _view,
    date: _date,
    dayCount: _dayCount,
    selection: _selection,
    interactions: _interactions,
    viewSettings: _viewSettings,
    loading: _loading,
    disabled: _disabled,
    views: _views,
    timeZone: _timeZone,
    locale: _locale,
    weekStartsOn: _weekStartsOn,
    dayStartHour: _dayStartHour,
    dayEndHour: _dayEndHour,
    slotDuration: _slotDuration,
    snapDuration: _snapDuration,
    agendaDayCount: _agendaDayCount,
    fixedWeeks: _fixedWeeks,
    showOutsideDays: _showOutsideDays,
    i18n: _i18n,
    labels: _labels,
    resources: _resources,
    getEventPriority: _getEventPriority,
    eventOrder: _eventOrder,
    getOccurrences: _getOccurrences,
    weekendDays: _weekendDays,
    activation: _activation,
    now: _now,
    onEventClick: _onEventClick,
    onEventDoubleClick: _onEventDoubleClick,
    onEventUpdate: _onEventUpdate,
    canDropEvent: _canDropEvent,
    onDragBlocked: _onDragBlocked,
    onSlotClick: _onSlotClick,
    onSelectSlot: _onSelectSlot,
    canSelectSlot: _canSelectSlot,
    onRangeChange: _onRangeChange,
    onViewChange: _onViewChange,
    onDateChange: _onDateChange,
    onDayCountChange: _onDayCountChange,
    onSelectionChange: _onSelectionChange,
    onInteractionsChange: _onInteractionsChange,
    onViewSettingsChange: _onViewSettingsChange,
    onMoreClick: _onMoreClick,
    onEventCommit: _onEventCommit,
    ...rest
  } = props;
  return rest;
}

/** The host element's props: everything the calendar does not read itself. */
function hostPropsOf(props: EventCalendarRootProps): EventCalendarHostProps {
  const {
    scrollToHour: _scrollToHour,
    nowIndicator: _nowIndicator,
    interval: _interval,
    maxEventsPerCell: _maxEventsPerCell,
    showWeekNumbers: _showWeekNumbers,
    enableShortcuts: _enableShortcuts,
    stickyNav: _stickyNav,
    dayClassName: _dayClassName,
    todayClassName: _todayClassName,
    showDayAddButton: _showDayAddButton,
    offDays: _offDays,
    classNames: _classNames,
    components: _components,
    renderEvent: _renderEvent,
    renderAgendaEvent: _renderAgendaEvent,
    renderAgendaEventDetails: _renderAgendaEventDetails,
    renderMonthCell: _renderMonthCell,
    renderDayHeader: _renderDayHeader,
    renderTimeGutterSlot: _renderTimeGutterSlot,
    renderMoreIndicator: _renderMoreIndicator,
    renderMoreContent: _renderMoreContent,
    renderDayColumnBackground: _renderDayColumnBackground,
    renderNowIndicator: _renderNowIndicator,
    renderNoEvents: _renderNoEvents,
    renderResourceHeader: _renderResourceHeader,
    dayCountPresets: _dayCountPresets,
    compactEventMinutes: _compactEventMinutes,
    morePopoverAlign: _morePopoverAlign,
    nowIndicatorInterval: _nowIndicatorInterval,
    navButtonVariant: _navButtonVariant,
    navButtonSize: _navButtonSize,
    variant: _variant,
    size: _size,
    className: _className,
    children: _children,
    ...host
  } = withoutOptions(props);
  return host;
}

/** The calendar's root without its provider, for composing the state yourself. */
export const EventCalendarRoot = React.forwardRef<HTMLDivElement, EventCalendarRootProps>(
  function EventCalendarRoot(props, forwardedRef): React.JSX.Element {
    const { variant, size, className, children, disabled = false } = props;
    const settings = useCalendarSettings(props);
    const nowMs = useCalendarClock(props.now, nowIntervalOf(props));
    const model = useCalendarModel(props, settings);
    const { state, index } = model;
    const api = useCalendarApi(props, settings, model, nowMs);
    const [drag, setDrag] = React.useState<EventCalendarDragState | null>(null);
    const [slotDraft, setSlotDraft] = React.useState<EventCalendarSlotDraft | null>(null);
    const [announcement, setAnnouncement] = React.useState("");
    const rootRef = React.useRef<HTMLDivElement | null>(null);
    const setRootRef = React.useCallback(
      (node: HTMLDivElement | null): void => {
        rootRef.current = node;
        assignRef(forwardedRef, node);
      },
      [forwardedRef],
    );
    // Read after each commit by pointer gestures that outlive their render (`internals.readLatest`).
    const latestRef = React.useRef<EventCalendarContextValue | null>(null);
    const readLatest = React.useCallback((): EventCalendarContextValue => {
      if (latestRef.current === null) {
        throw new Error("readLatest is for event handlers: the calendar has not committed yet");
      }
      return latestRef.current;
    }, []);
    const internals = useCalendarInternals(props, state.selection, {
      setDrag,
      setSlotDraft,
      announce: setAnnouncement,
      rootRef,
      readLatest,
    });
    const contextValue = React.useMemo(
      (): EventCalendarContextValue => ({ settings, state, index, api, internals }),
      [settings, state, index, api, internals],
    );
    React.useLayoutEffect((): void => {
      latestRef.current = contextValue;
    });
    const dragValue = React.useMemo((): EventCalendarDragContextValue => ({ drag, slotDraft }), [drag, slotDraft]);
    const viewConfig = useCalendarViewConfig(props);
    useRangeChangeReport(props, state, settings.timeZone);
    useViewShortcuts(rootRef, viewConfig.enableShortcuts, settings, api);

    return (
      <EventCalendarContext.Provider value={contextValue}>
        <EventCalendarDragContext.Provider value={dragValue}>
          <EventCalendarViewConfigContext.Provider value={viewConfig}>
            <EventCalendarClockContext.Provider value={nowMs}>
              <EventCalendarDraggingKeyContext.Provider value={drag?.occurrence.key ?? null}>
                <div
                  ref={setRootRef}
                  data-slot="event-calendar"
                  data-view={state.view}
                  data-loading={state.loading ? "" : undefined}
                  aria-busy={state.loading}
                  aria-disabled={disabled ? true : undefined}
                  className={cn(
                    eventCalendarVariants({
                      variant,
                      size,
                      state: disabled ? "disabled" : state.loading ? "loading" : "default",
                    }),
                    className,
                  )}
                  {...hostPropsOf(props)}
                >
                  {children}
                  <div data-slot="event-calendar-announcer" aria-live="polite" className="sr-only">
                    {announcement}
                  </div>
                </div>
              </EventCalendarDraggingKeyContext.Provider>
            </EventCalendarClockContext.Provider>
          </EventCalendarViewConfigContext.Provider>
        </EventCalendarDragContext.Provider>
      </EventCalendarContext.Provider>
    );
  },
);
