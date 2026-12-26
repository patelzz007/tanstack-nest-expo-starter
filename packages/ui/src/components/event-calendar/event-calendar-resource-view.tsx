"use client"

import {
  defaultEventCalendarViewKit,
  type EventCalendarViewKit,
} from "@repo/ui/components/event-calendar/event-calendar-event"
import type { ReactElement } from "react"
import {
  defaultEventCalendarTimeGridParts,
  type EventCalendarTimeGridParts,
} from "@repo/ui/components/event-calendar/event-calendar-time-grid"
import { useEffect, useMemo, useRef, type CSSProperties } from "react"
import { EventCalendarViewContext } from "@repo/ui/components/event-calendar/event-calendar"
import {
  wasRecentChipPress,
  wasRecentDrag,
} from "@repo/ui/components/event-calendar/event-calendar-dnd"
import {
  EVENT_CALENDAR_GHOST,
  EVENT_CALENDAR_SCROLL_RING,
  EVENT_CALENDAR_SLOT_DRAFT,
} from "@repo/ui/components/event-calendar/event-calendar-event"
import {
  asHtmlElement,
  flattenResources,
  getDayKey,
  getDayTotalMinutes,
  packTimedSegments,
  resolveOffDay,
  snapMinutes,
  toZoned,
  zonedStartOfDay,
} from "@repo/ui/components/event-calendar/event-calendar-lib"
import {
  EVENT_TRACK_WIDTH,
  minuteBlockStyle,
} from "@repo/ui/components/event-calendar/event-calendar-time-grid"
import type {
  EventCalendarResource,
  EventCalendarSegment,
} from "@repo/ui/components/event-calendar/event-calendar-types"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { addDays, addMinutes } from "date-fns"

import { cn } from "cn"
import { ScrollArea } from "@repo/ui/components/scroll-area"

/** The root's hour row height, read by every time-positioned block. */
interface HourHeightStyle extends CSSProperties {
  "--ec-hour-height": string
}

/** A positioned timed chip and its stacking level. */
interface ChipStyle extends CSSProperties {
  "--ec-z": number
}

/** The drag ghost and the event color it paints with. */
interface GhostStyle extends CSSProperties {
  "--ec-event-color": string
}

/** A span in minutes from the zoned day start. */
interface MinuteWindow {
  from: number
  to: number
}

const ROOT_STYLE: HourHeightStyle = { "--ec-hour-height": "4rem" }

interface EventCalendarResourceViewProps extends useRender.ComponentProps<"div"> {
  dayStartHour?: number
  dayEndHour?: number
  showAllDay?: boolean
  /** Gutter/gridline interval in minutes; defaults to the interval view config. */
  interval?: number
}

function ghostStyle(
  window: MinuteWindow,
  boundsStartMin: number,
  color: string | undefined
): GhostStyle {
  return {
    ...minuteBlockStyle(window.from, window.to, boundsStartMin),
    "--ec-event-color": color ?? "var(--color-primary)",
  }
}

interface EventCalendarResourceParts {
  EventCalendarResourceView: (
    props: EventCalendarResourceViewProps
  ) => ReactElement
}

/** Builds the resource view for one calendar. */
function createEventCalendarResourceView<TData extends object>(
  kit: EventCalendarViewKit<TData>,
  timeGrid: EventCalendarTimeGridParts
): EventCalendarResourceParts {
  const {
    useEventCalendar,
    useEventCalendarDay,
    useEventCalendarSelector,
    useEventCalendarSettings,
    useEventCalendarViewConfig,
    useEventCalendarViewSettings,
    useEventCalendarGestures,
    EventCalendarEvent,
  } = kit
  const { EventCalendarNowIndicator, EventCalendarTimeGutter } = timeGrid

  const EMPTY_ALL_DAY_SEGMENTS: EventCalendarSegment<TData>[] = []

  /** Leaf resources become booking columns for the anchor day. */
  function EventCalendarResourceView({
    className,
    render,
    dayStartHour,
    dayEndHour,
    showAllDay = true,
    interval: intervalProp,
    ...props
  }: EventCalendarResourceViewProps) {
    const instance = useEventCalendar()
    const settings = useEventCalendarSettings()
    const viewConfig = useEventCalendarViewConfig()
    const { effective } = useEventCalendarViewSettings()
    const anchorDate = useEventCalendarSelector((state) => state.date, {
      isEqual: (a, b) => a.getTime() === b.getTime(),
    })

    const startHour = dayStartHour ?? settings.dayStartHour
    const endHour = dayEndHour ?? settings.dayEndHour
    const interval = Math.min(
      Math.max(intervalProp ?? viewConfig.interval, 5),
      240
    )
    const contained = viewConfig.scrollMode !== "page"
    const day = zonedStartOfDay(anchorDate, settings.timeZone)

    const resources = useMemo(
      () =>
        flattenResources(settings.resources)
          .filter(({ resource }) => !resource.children?.length)
          .map(({ resource }) => resource),
      [settings.resources]
    )

    // Initial scroll + api.scrollToTime (same contract as the time grid)
    const scrollRef = useRef<HTMLDivElement | null>(null)
    useEffect(() => {
      // The wrapper only mounts in contained mode, and both scroller variants
      // render the viewport inside it.
      const viewport = asHtmlElement(
        scrollRef.current?.querySelector("[data-slot=scroll-area-viewport]")
      )
      if (!contained || !viewport) return
      const slotRow = asHtmlElement(
        viewport.querySelector("[data-slot=event-calendar-time-gutter] > div")
      )
      const slotPx = slotRow?.getBoundingClientRect().height || 64
      const pxPerMinute = slotPx / interval
      const scrollTo = (minutes: number) => {
        // keep the hour label above the target line visible (it hangs -top-2)
        viewport.scrollTo({
          top: Math.max(0, (minutes - startHour * 60) * pxPerMinute - 12),
        })
      }
      scrollTo(viewConfig.scrollToHour * 60)
      instance.internals.registerScrollHandler((time) => {
        const minutes =
          time instanceof Date
            ? toZoned(time, settings.timeZone).getHours() * 60 +
              toZoned(time, settings.timeZone).getMinutes()
            : time
        scrollTo(minutes)
      })
      // Classic (width-consuming) scrollbars squeeze the scrolling track while
      // the header/all-day rows outside keep full width, drifting the column
      // borders. Mirror the measured gutter onto those rows via a CSS var -
      // 0px for overlay scrollbars and the custom ScrollArea, so both modes
      // lay out identically.
      const root = asHtmlElement(
        viewport.closest(
          "[data-slot=event-calendar-time-grid], [data-slot=event-calendar-resource-view]"
        )
      )
      const syncScrollbarGutter = () => {
        root?.style.setProperty(
          "--ec-scrollbar-w",
          `${viewport.offsetWidth - viewport.clientWidth}px`
        )
      }
      syncScrollbarGutter()
      const gutterObserver = new ResizeObserver(syncScrollbarGutter)
      gutterObserver.observe(viewport)
      return () => {
        instance.internals.registerScrollHandler(null)
        gutterObserver.disconnect()
      }
    }, [
      contained,
      instance,
      settings.timeZone,
      startHour,
      interval,
      viewConfig.scrollToHour,
      // scrollbars custom<->native swaps the scroller DOM: re-bind the
      // viewport, the scroll wiring, and the measured --ec-scrollbar-w
      viewConfig.scrollbars,
    ])

    const slots = useMemo(() => {
      const result: number[] = []
      for (let m = startHour * 60; m < endHour * 60; m += interval) {
        result.push(m)
      }
      return result
    }, [startHour, endHour, interval])

    // All-day segments for renderAllDaySection - the same index bucket the
    // cells read; inert (stable empty array, so the subscription never
    // re-renders) while the override is unset.
    const allDaySegments = useEventCalendarSelector<
      EventCalendarSegment<TData>[]
    >(
      () =>
        viewConfig.renderAllDaySection
          ? (instance.internals
              .getIndex()
              .byDay.get(getDayKey(day, settings.timeZone))?.allDay ??
            EMPTY_ALL_DAY_SEGMENTS)
          : EMPTY_ALL_DAY_SEGMENTS,
      {
        isEqual: (a, b) =>
          a === b ||
          (a.length === b.length && a.every((segment, i) => segment === b[i])),
      }
    )

    const gridTemplateColumns = `repeat(${resources.length || 1}, minmax(var(--ec-resource-col-min,8rem), 1fr))`

    const track = (
      <div className="relative flex">
        {/* shared gutter component, so renderTimeGutterSlot and
          classNames.timeGutter customizations apply here too */}
        <EventCalendarTimeGutter
          days={[day]}
          slots={slots}
          startHour={startHour}
          interval={interval}
        />
        <div className="grid min-w-0 flex-1" style={{ gridTemplateColumns }}>
          {resources.map((resource) => (
            <EventCalendarResourceColumn
              key={resource.id}
              resource={resource}
              day={day}
              startHour={startHour}
              endHour={endHour}
              interval={interval}
            />
          ))}
        </div>
        {effective.nowIndicator && (
          <EventCalendarNowIndicator
            days={[day]}
            startHour={startHour}
            endHour={endHour}
          />
        )}
      </div>
    )

    const defaultProps = {
      "data-slot": "event-calendar-resource-view",
      "data-view": "resource",
      className: cn(
        "flex flex-col border-t",
        contained && "min-h-0 flex-1 overflow-hidden rounded-b-[inherit]",
        viewConfig.classNames?.timeGrid,
        className
      ),
      style: ROOT_STYLE,
      children: (
        <>
          {/* Resource header row */}
          <div
            className={cn(
              "flex border-b pe-(--ec-scrollbar-w,0px)",
              !contained &&
                "bg-background sticky top-(--ec-sticky-offset,0px) z-20",
              viewConfig.classNames?.timeGridHeader
            )}
          >
            <div className="w-(--ec-gutter-width,4.5rem) shrink-0 border-e" />
            <div
              className="grid min-w-0 flex-1"
              style={{ gridTemplateColumns }}
            >
              {resources.map((resource) => (
                <div
                  key={resource.id}
                  data-slot="event-calendar-resource-header"
                  className={cn(
                    "min-w-0 truncate border-e px-2 py-1.5 text-center font-medium last:border-e-0",
                    viewConfig.classNames?.resourceHeader
                  )}
                >
                  {viewConfig.renderResourceHeader?.({ resource }) ??
                    resource.title}
                </div>
              ))}
            </div>
          </div>
          {/* All-day row per resource */}
          {showAllDay && (
            <div
              data-slot="event-calendar-all-day-section"
              className={cn(
                "flex border-b pe-(--ec-scrollbar-w,0px)",
                viewConfig.classNames?.allDaySection
              )}
            >
              {viewConfig.renderAllDaySection?.({
                days: [day],
                segments: allDaySegments,
              }) ?? (
                <>
                  <div
                    className={cn(
                      // pt-1.5 matches the all-day cell's top inset; the inner box is
                      // one bar-row tall and centers the label so it sits on the SAME
                      // baseline as the first all-day chip and stays top-aligned when
                      // the chips wrap onto more lanes (mirrors the time-grid label)
                      "text-muted-foreground w-(--ec-gutter-width,4.5rem) shrink-0 border-e ps-2 pe-2.5 pt-1.5",
                      viewConfig.classNames?.allDayLabel
                    )}
                  >
                    <span className="flex h-[calc(var(--ec-month-bar-h,1.625rem)-0.125rem)] items-center justify-end">
                      {settings.i18n.labels.allDay}
                    </span>
                  </div>
                  <div
                    className="grid min-w-0 flex-1"
                    style={{ gridTemplateColumns }}
                  >
                    {resources.map((resource) => (
                      <EventCalendarResourceAllDayCell
                        key={resource.id}
                        resource={resource}
                        day={day}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          {contained ? (
            <div
              ref={scrollRef}
              className={cn(
                "relative min-h-0 flex-1 rounded-b-[inherit]",
                EVENT_CALENDAR_SCROLL_RING
              )}
            >
              {viewConfig.scrollbars === "native" ? (
                <div
                  data-slot="scroll-area-viewport"
                  data-ec-native-scroll=""
                  className="h-full overflow-y-auto outline-none"
                >
                  {track}
                </div>
              ) : (
                <ScrollArea className="h-full rounded-[inherit] *:data-[slot=scroll-area-viewport]:focus-visible:ring-0 *:data-[slot=scroll-area-viewport]:focus-visible:outline-none">
                  {track}
                </ScrollArea>
              )}
            </div>
          ) : (
            track
          )}
        </>
      ),
    }

    return (
      <EventCalendarViewContext.Provider value={{ view: "resource" }}>
        {useRender({
          defaultTagName: "div",
          render,
          props: mergeProps<"div">(defaultProps, props),
        })}
      </EventCalendarViewContext.Provider>
    )
  }

  function EventCalendarResourceAllDayCell({
    resource,
    day,
  }: {
    resource: EventCalendarResource
    day: Date
  }) {
    const settings = useEventCalendarSettings()
    const viewConfig = useEventCalendarViewConfig()
    const { effective } = useEventCalendarViewSettings()
    const gestures = useEventCalendarGestures()
    const { segments } = useEventCalendarDay(day)
    const mine = segments.allDay.filter(
      (segment) => segment.occurrence.event.resourceId === resource.id
    )
    const dayStart = zonedStartOfDay(day, settings.timeZone)
    const dayEnd = addDays(toZoned(dayStart, settings.timeZone), 1)
    // `offDays` is `boolean | EventCalendarOffDaysConfig`: only a config object
    // passes the instanceof test.
    const offDaysConfig =
      viewConfig.offDays instanceof Object ? viewConfig.offDays : undefined
    const isOff = resolveOffDay(
      day,
      settings.timeZone,
      effective.offDays ? (offDaysConfig ?? true) : false,
      settings.weekendDays
    )
    const offClassName = offDaysConfig?.className || "bg-muted/25"
    const isDropTarget = useEventCalendarSelector<"valid" | "invalid" | null>(
      (state) => {
        const drag = state.drag
        if (!drag || !drag.proposedDayGranular) return null
        const covered =
          drag.proposedStart < dayEnd && drag.proposedEnd > dayStart
        if (!covered) return null
        return drag.valid ? "valid" : "invalid"
      }
    )
    // Slot-draft highlight, mirroring the time-grid all-day cell. The dnd
    // layer's all-day create branch does not plumb resourceId into the draft,
    // so every resource cell covering the day highlights together.
    const inDraft = useEventCalendarSelector<boolean>((state) => {
      const draft = state.slotDraft
      if (!draft || !draft.allDay) return false
      return draft.start < dayEnd && draft.end > dayStart
    })
    return (
      <div
        data-slot="event-calendar-all-day-cell"
        // data-ec-day makes this a DnD day target: without it collectSurface()
        // finds no cells and dragging an all-day chip silently converts it to
        // a timed event via the column branch
        data-ec-day={dayStart.getTime()}
        data-drop-target={isDropTarget ?? undefined}
        data-off={isOff || undefined}
        className={cn(
          // reserve one bar row so the all-day row keeps the same height with or
          // without events, matching the time-grid all-day row (which reserves
          // the same via its bars-grid minHeight)
          "relative flex min-h-[calc(var(--ec-month-bar-h,1.625rem)+0.625rem)] min-w-0 flex-col gap-0.5 border-e px-1 py-1.5 last:border-e-0",
          isOff && offClassName,
          viewConfig.dayClassName?.(day),
          inDraft &&
            cn(
              EVENT_CALENDAR_SLOT_DRAFT.surface,
              EVENT_CALENDAR_SLOT_DRAFT.segment,
              EVENT_CALENDAR_SLOT_DRAFT.segmentStart,
              EVENT_CALENDAR_SLOT_DRAFT.segmentEnd,
              viewConfig.classNames?.slotDraft
            ),
          viewConfig.classNames?.allDayCell
        )}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) gestures.beginCreate(e, day, true)
        }}
        onClick={(e) => {
          if (
            e.target === e.currentTarget &&
            !wasRecentDrag() &&
            !wasRecentChipPress()
          ) {
            settings.onSlotClick?.(
              {
                date: dayStart,
                allDay: true,
                view: "resource",
                resourceId: resource.id,
              },
              e
            )
          }
        }}
      >
        {mine.map((segment) => (
          <EventCalendarEvent
            key={segment.occurrence.key}
            segment={segment}
            // one bar-row tall, matching the time-grid all-day bars so the row
            // height stays identical across views (and equals the reserved min)
            className="h-[calc(var(--ec-month-bar-h,1.625rem)-0.125rem)]"
          />
        ))}
        {isDropTarget && (
          <span
            aria-hidden
            data-slot="event-calendar-drop-indicator"
            data-drop-target={isDropTarget}
            className={cn(
              "pointer-events-none absolute inset-0.5 z-10 rounded-sm border border-dashed",
              isDropTarget === "valid"
                ? "border-primary/50"
                : "border-destructive/60",
              viewConfig.classNames?.dropIndicator
            )}
          />
        )}
      </div>
    )
  }

  function EventCalendarResourceColumn({
    resource,
    day,
    startHour,
    endHour,
    interval,
  }: {
    resource: EventCalendarResource
    day: Date
    startHour: number
    endHour: number
    interval: number
  }) {
    const settings = useEventCalendarSettings()
    const viewConfig = useEventCalendarViewConfig()
    const { effective } = useEventCalendarViewSettings()
    const gestures = useEventCalendarGestures()
    const { segments, isToday } = useEventCalendarDay(day)
    // `offDays` is `boolean | EventCalendarOffDaysConfig`: only a config object
    // passes the instanceof test.
    const offDaysConfig =
      viewConfig.offDays instanceof Object ? viewConfig.offDays : undefined
    const isOff = resolveOffDay(
      day,
      settings.timeZone,
      effective.offDays ? (offDaysConfig ?? true) : false,
      settings.weekendDays
    )
    const offClassName = offDaysConfig?.className || "bg-muted/25"

    const timeZone = settings.timeZone
    const dayStart = zonedStartOfDay(day, timeZone)
    const totalMinutes = getDayTotalMinutes(day, timeZone)
    const boundsStartMin = startHour * 60
    const boundsEndMin = Math.min(endHour * 60, totalMinutes)
    const boundsMinutes = Math.max(60, boundsEndMin - boundsStartMin)

    // Filter this resource's timed segments and repack per column.
    // Clones keep the shared index cache untouched. Segments the day bounds clip
    // away are dropped here too, otherwise they hold a column nobody can see and
    // leave a phantom empty half beside the first in-bounds chip.
    const packed = useMemo(() => {
      const mine = segments.timed.flatMap((segment) => {
        if (segment.occurrence.event.resourceId !== resource.id) return []
        const startMin = Math.max(segment.startMin ?? 0, boundsStartMin)
        const endMin = Math.min(segment.endMin ?? startMin, boundsEndMin)
        if (endMin <= boundsStartMin || startMin >= boundsEndMin) return []
        return [{ segment: { ...segment }, startMin, endMin }]
      })
      // writes column/columnCount/columnSpan onto the clones
      packTimedSegments(mine.map(({ segment }) => segment))
      return mine
    }, [segments.timed, resource.id, boundsStartMin, boundsEndMin])

    const dragGhost = useEventCalendarSelector<{
      window: MinuteWindow
      valid: boolean
      kind: string
      color?: string
      title: string
      occurrence: EventCalendarSegment<TData>["occurrence"]
      proposedStart: Date
      proposedEnd: Date
    } | null>(
      (state) => {
        const drag = state.drag
        if (!drag || drag.proposedDayGranular) return null
        // Moves carry a proposedResourceId (they can cross columns); resizes stay
        // in place and leave it undefined, so fall back to the event's own
        // resource - otherwise the resize ghost is filtered out of every column.
        const targetResourceId =
          drag.proposedResourceId ?? drag.occurrence.event.resourceId
        if (targetResourceId !== resource.id) return null
        const from = Math.max(
          (drag.proposedStart.getTime() - dayStart.getTime()) / 60000,
          boundsStartMin
        )
        const to = Math.min(
          (drag.proposedEnd.getTime() - dayStart.getTime()) / 60000,
          boundsEndMin
        )
        if (to <= from) return null
        return {
          window: { from, to },
          valid: drag.valid,
          kind: drag.kind,
          color: drag.occurrence.event.color,
          title: drag.occurrence.event.title,
          occurrence: drag.occurrence,
          proposedStart: drag.proposedStart,
          proposedEnd: drag.proposedEnd,
        }
      },
      {
        isEqual: (a, b) =>
          a === b ||
          (a !== null &&
            b !== null &&
            a.window.from === b.window.from &&
            a.window.to === b.window.to &&
            a.valid === b.valid &&
            a.proposedStart.getTime() === b.proposedStart.getTime() &&
            a.proposedEnd.getTime() === b.proposedEnd.getTime()),
      }
    )

    // Instants behind `draftWindow` below, for the range readout. Same
    // resource filter, so a draft on a neighbouring resource never labels this
    // column.
    const draftRange = useEventCalendarSelector<{
      start: Date
      end: Date
    } | null>(
      (state) => {
        const draft = state.slotDraft
        if (!draft || draft.allDay || draft.resourceId !== resource.id) {
          return null
        }
        return { start: draft.start, end: draft.end }
      },
      {
        isEqual: (a, b) =>
          a === b ||
          (a !== null &&
            b !== null &&
            a.start.getTime() === b.start.getTime() &&
            a.end.getTime() === b.end.getTime()),
      }
    )

    const draftWindow = useEventCalendarSelector<MinuteWindow | null>(
      (state) => {
        const draft = state.slotDraft
        if (!draft || draft.allDay || draft.resourceId !== resource.id) {
          return null
        }
        const from = Math.max(
          (draft.start.getTime() - dayStart.getTime()) / 60000,
          boundsStartMin
        )
        const to = Math.min(
          (draft.end.getTime() - dayStart.getTime()) / 60000,
          boundsEndMin
        )
        return to > from ? { from, to } : null
      },
      {
        isEqual: (a, b) =>
          a === b ||
          (a !== null && b !== null && a.from === b.from && a.to === b.to),
      }
    )

    return (
      <div
        data-slot="event-calendar-day-column"
        data-today={isToday || undefined}
        data-off={isOff || undefined}
        data-ec-day={dayStart.getTime()}
        data-ec-bounds-start={boundsStartMin}
        data-ec-bounds-end={boundsEndMin}
        data-ec-resource={resource.id}
        data-drop-target={
          dragGhost ? (dragGhost.valid ? "valid" : "invalid") : undefined
        }
        role="group"
        aria-label={resource.title}
        className={cn(
          "relative min-w-0 border-e last:border-e-0",
          isOff && offClassName,
          // the resource view is a single day, so today gets no column tint (the
          // header marks it); only a consumer todayClassName can tint it
          isToday && viewConfig.todayClassName,
          viewConfig.dayClassName?.(day),
          viewConfig.classNames?.dayColumn
        )}
        style={{
          height: `calc(var(--ec-hour-height) * ${boundsMinutes / 60})`,
          backgroundImage: `repeating-linear-gradient(to bottom, transparent, transparent calc(var(--ec-hour-height) * ${interval / 60} - var(--ec-slot-line-width, 1px)), var(--ec-slot-line-color, var(--color-border)) calc(var(--ec-hour-height) * ${interval / 60} - var(--ec-slot-line-width, 1px)), var(--ec-slot-line-color, var(--color-border)) calc(var(--ec-hour-height) * ${interval / 60}))`,
        }}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) gestures.beginCreate(e, day, false)
        }}
        onClick={(e) => {
          if (
            e.target !== e.currentTarget ||
            wasRecentDrag() ||
            wasRecentChipPress()
          )
            return
          const rect = e.currentTarget.getBoundingClientRect()
          const pxPerMinute = rect.height / boundsMinutes
          const minutes = snapMinutes(
            boundsStartMin + (e.clientY - rect.top) / pxPerMinute,
            settings.snapDuration
          )
          const clamped = Math.min(
            Math.max(minutes, boundsStartMin),
            boundsEndMin - settings.slotDuration
          )
          settings.onSlotClick?.(
            {
              date: addMinutes(dayStart, clamped),
              end: addMinutes(dayStart, clamped + settings.slotDuration),
              allDay: false,
              view: "resource",
              resourceId: resource.id,
            },
            e
          )
        }}
      >
        {packed.map(({ segment, startMin, endMin }) => {
          // packTimedSegments sets all three; the segment type leaves them optional
          const { columnCount = 1, column = 0, columnSpan = 1 } = segment
          const style: ChipStyle = {
            ...minuteBlockStyle(startMin, endMin, boundsStartMin),
            left: `calc(${EVENT_TRACK_WIDTH} * ${column / columnCount})`,
            width: `calc(${EVENT_TRACK_WIDTH} * ${columnSpan / columnCount})`,
            "--ec-z": segment.occurrence.event.zIndex ?? 10 + column,
          }
          // Strict side-by-side columns - no cascade overlap (fade-truncate +
          // hover reveal carry the legibility); the ring separates neighbors.
          return (
            <div
              key={segment.occurrence.key}
              // min-h keeps 15-min chips readable (Google-style: the block may
              // slightly outgrow its true window); hover raises a squeezed
              // cascade chip above its overlapping neighbors
              className="absolute z-(--ec-z) min-h-(--ec-event-min-h,1.5rem) px-0.5 hover:z-40"
              style={style}
            >
              <EventCalendarEvent
                segment={segment}
                className={cn(
                  columnCount > 1 && "ring-background ring-1",
                  // short chips: single centered row, exact-fit line height so
                  // the title never slices mid-glyph
                  endMin - startMin < viewConfig.compactEventMinutes
                    ? "h-full gap-1 py-0 leading-4"
                    : "h-full flex-col items-start justify-start gap-0 py-1",
                  viewConfig.classNames?.timedChip
                )}
              />
            </div>
          )
        })}
        {/* Standardized ghost (EVENT_CALENDAR_GHOST): faint drop placeholder
          for moves (the cursor-attached carry clone owns the visual), dashed
          clone for resizes, destructive marking when invalid. */}
        {dragGhost && (
          <div
            data-slot="event-calendar-drag-ghost"
            data-kind={dragGhost.kind}
            data-drop-invalid={!dragGhost.valid || undefined}
            className={cn(
              "pointer-events-none absolute inset-x-0.5 z-50 min-h-(--ec-event-min-h,1.5rem)",
              dragGhost.kind === "move"
                ? cn(
                    EVENT_CALENDAR_GHOST.move,
                    !dragGhost.valid && EVENT_CALENDAR_GHOST.invalid
                  )
                : cn(
                    EVENT_CALENDAR_GHOST.resize,
                    !dragGhost.valid && EVENT_CALENDAR_GHOST.invalidResize
                  ),
              viewConfig.classNames?.dragGhost
            )}
            style={ghostStyle(
              dragGhost.window,
              boundsStartMin,
              dragGhost.color
            )}
          >
            {dragGhost.kind !== "move" && (
              <EventCalendarEvent
                preview
                segment={{
                  occurrence: {
                    ...dragGhost.occurrence,
                    start: dragGhost.proposedStart,
                    end: dragGhost.proposedEnd,
                    allDay: false,
                  },
                  day,
                  isStart: true,
                  isEnd: true,
                  continuesBefore: false,
                  continuesAfter: false,
                  startMin: dragGhost.window.from,
                  endMin: dragGhost.window.to,
                }}
                className={cn(
                  dragGhost.window.to - dragGhost.window.from <
                    viewConfig.compactEventMinutes
                    ? "h-full gap-1 py-0 leading-4"
                    : "h-full flex-col items-start justify-start gap-0 py-1",
                  viewConfig.classNames?.timedChip,
                  "inset-ring-0",
                  !dragGhost.valid && EVENT_CALENDAR_GHOST.invalidContent
                )}
              />
            )}
          </div>
        )}
        {draftWindow && (
          <div
            data-slot="event-calendar-slot-draft"
            className={cn(
              EVENT_CALENDAR_SLOT_DRAFT.box,
              "pointer-events-none absolute inset-x-0.5 z-40 overflow-hidden",
              viewConfig.classNames?.slotDraft
            )}
            style={minuteBlockStyle(
              draftWindow.from,
              draftWindow.to,
              boundsStartMin
            )}
          >
            {draftRange && (
              <span className={cn("block", EVENT_CALENDAR_SLOT_DRAFT.label)}>
                {settings.i18n.functions.formatEventTime(
                  toZoned(draftRange.start, settings.timeZone),
                  toZoned(draftRange.end, settings.timeZone),
                  false,
                  { locale: settings.locale }
                )}
              </span>
            )}
          </div>
        )}
      </div>
    )
  }

  return { EventCalendarResourceView }
}

/** Bound to the calendar for loosely typed data. */
const defaultEventCalendarResourceParts = createEventCalendarResourceView(
  defaultEventCalendarViewKit,
  defaultEventCalendarTimeGridParts
)
const { EventCalendarResourceView } = defaultEventCalendarResourceParts

export {
  createEventCalendarResourceView,
  defaultEventCalendarResourceParts,
  EventCalendarResourceView,
}
export type { EventCalendarResourceParts, EventCalendarResourceViewProps }
