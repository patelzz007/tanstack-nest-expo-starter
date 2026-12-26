"use client"

import {
  defaultEventCalendarCore,
  type EventCalendarCore,
} from "@repo/ui/components/event-calendar/event-calendar"
import {
  defaultEventCalendarGestures,
  type EventCalendarGestureParts,
} from "@repo/ui/components/event-calendar/event-calendar-dnd"
import type { ReactElement } from "react"
import type { DataObject } from "@repo/ui/lib/types"
import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react"
import { useEventCalendarViewContext } from "@repo/ui/components/event-calendar/event-calendar"
import {
  markChipPress,
  wasRecentDrag,
} from "@repo/ui/components/event-calendar/event-calendar-dnd"
import {
  spansMultipleDays,
  toZoned,
  zonedStartOfDay,
} from "@repo/ui/components/event-calendar/event-calendar-lib"
import type {
  EventCalendarOccurrence,
  EventCalendarSegment,
} from "@repo/ui/components/event-calendar/event-calendar-types"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { addDays, format } from "date-fns"

import { cn } from "cn"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@repo/ui/components/tooltip"
import { RepeatIcon } from "lucide-react"

/** Event color presets; each stays legible on light and dark surfaces. */
const EVENT_CALENDAR_COLORS: Array<{ name: string; value: string }> = [
  { name: "Blue", value: "var(--color-blue-500)" },
  { name: "Emerald", value: "var(--color-emerald-500)" },
  { name: "Violet", value: "var(--color-violet-500)" },
  { name: "Rose", value: "var(--color-rose-500)" },
  { name: "Amber", value: "var(--color-amber-500)" },
  { name: "Cyan", value: "var(--color-cyan-500)" },
  { name: "Orange", value: "var(--color-orange-500)" },
  { name: "Pink", value: "var(--color-pink-500)" },
  { name: "Teal", value: "var(--color-teal-500)" },
  { name: "Indigo", value: "var(--color-indigo-500)" },
]

/**
 * Drag-ghost surfaces, shared verbatim by every view. A move CARRIES the
 * event: the dnd engine attaches a full clone to the cursor
 * (data-slot=event-calendar-drag-carry), so this in-grid ghost is only the
 * dashed placeholder for the snapped drop slot. A resize STRETCHES instead:
 * the chip itself at the proposed extent, dashed rather than solid.
 */
const EVENT_CALENDAR_GHOST: Readonly<
  Record<
    "move" | "resize" | "invalid" | "invalidResize" | "invalidContent",
    string
  >
> = {
  move: "rounded-sm border border-dashed border-(--ec-event-color)/50 bg-(--ec-event-color)/8",
  resize:
    "rounded-sm border border-dashed border-(--ec-event-color)/70 overflow-hidden",
  invalid: "border-destructive/70 bg-destructive/10",
  invalidResize: "border-destructive/70",
  /** Applied to the clone inside an invalid resize ghost. */
  invalidContent: "opacity-60",
}

/**
 * Fade-out truncation for stacked timed blocks, where squeezed cascade
 * columns clip titles into a mash of glyphs; a right-edge mask fade reads
 * cleaner than an ellipsis at those widths. Masked ONLY below a 10rem
 * container: mask-image forces text off subpixel antialiasing, so masking
 * wide chips makes the whole grid read bolder and shimmer while resizing.
 * Wide chips keep the plain ellipsis. Exported for consumer renderEvent.
 */
const EVENT_CALENDAR_FADE_TRUNCATE =
  "w-full truncate @max-[10rem]:text-clip @max-[10rem]:[mask-image:linear-gradient(to_right,#000_calc(100%-0.75rem),transparent)] @max-[10rem]:rtl:[mask-image:linear-gradient(to_left,#000_calc(100%-0.75rem),transparent)]"

/**
 * A scrolling view's focus ring, on the box around its scroller (its own or a
 * ScrollArea's), as a layer over what it holds: a ring of the scroller's own is
 * clipped by the calendar and lies under the events.
 */
const EVENT_CALENDAR_SCROLL_RING =
  "after:ring-ring/50 after:outline-ring/50 after:pointer-events-none after:absolute after:inset-0 after:z-40 after:rounded-[inherit] after:-outline-offset-1 after:ring-inset has-[>:focus-visible,>[data-slot=scroll-area]>:focus-visible]:after:ring-[3px] has-[>:focus-visible,>[data-slot=scroll-area]>:focus-visible]:after:outline-1"

/**
 * The drag-to-create selection, shared by every view: a dashed primary
 * outline over a faint wash with the range printed inside. `box` is the timed
 * grid's single minute-positioned rectangle; `segment` is one day-cell slice
 * of a multi-cell draft, with side borders and rounding only on the run's two
 * ends so it reads as one dashed box rather than a row of them.
 */
const EVENT_CALENDAR_SLOT_DRAFT: Readonly<
  Record<
    "box" | "segment" | "segmentStart" | "segmentEnd" | "surface" | "label",
    string
  >
> = {
  box: "rounded-sm border border-dashed border-primary/40 bg-primary/5",
  segment: "border-y border-dashed border-primary/40",
  segmentStart: "rounded-s-sm border-s",
  segmentEnd: "rounded-e-sm border-e",
  /**
   * The wash for segmented views, on the CELL not the dashed overlay: the
   * overlay stacks above the chips, so tinting it would wash them instead.
   */
  surface: "bg-primary/5",
  /**
   * The range readout. `leading-none` is load-bearing: the shortest timed
   * draft is one snap interval tall (16px at the default 15-minute snap and
   * 4rem hour height), and looser leading renders ~18px, clipped by the
   * draft's own overflow-hidden.
   */
  label:
    "text-primary truncate px-1 py-0.5 text-[0.6875rem] leading-none font-medium",
}

/** Inline style that carries the event color to the chip's classes. */
interface EventColorStyle extends CSSProperties {
  "--ec-event-color": string
}

interface EventCalendarChipContextValue<TData extends object = DataObject> {
  occurrence: EventCalendarOccurrence<TData>
  segment: EventCalendarSegment<TData>
  isDragging: boolean
  isSelected: boolean
}

// Declared, so it does not widen to string inside the chip's props object.
const CHIP_BUTTON_TYPE: React.ComponentProps<"button">["type"] = "button"

// The clock has no event to subscribe to, so the snapshot is read on every
// render. Its server half reads no clock.
const subscribeToClock = () => () => {}
const onServer = () => false

interface EventCalendarEventProps<
  TData extends object = DataObject,
> extends Omit<useRender.ComponentProps<"button">, "children"> {
  segment: EventCalendarSegment<TData>
  /** Replaces the default chip CONTENT; the wrapper stays calendar-owned. */
  children?: ReactNode
  /**
   * Static drag clone: the chip as-is but inert - no gestures, resize
   * handles, selection/drag state, focus or pointer events.
   */
  preview?: boolean
}

/** What the chip is built from. */
type EventCalendarChipKit<TData extends object> = EventCalendarCore<TData> &
  EventCalendarGestureParts<TData>

interface EventCalendarChipParts<TData extends object> {
  EventCalendarEvent: (props: EventCalendarEventProps<TData>) => ReactElement
  useEventCalendarEventChip: () => EventCalendarChipContextValue<TData>
}

/** What the views are built from. */
type EventCalendarViewKit<TData extends object> = EventCalendarChipKit<TData> &
  EventCalendarChipParts<TData>

/** Builds the event chip for one calendar, with its own chip context. */
function createEventCalendarChip<TData extends object>(
  kit: EventCalendarChipKit<TData>
): EventCalendarChipParts<TData> {
  const {
    useEventCalendar,
    useEventCalendarSelector,
    useEventCalendarViewConfig,
    useEventCalendarGestures,
  } = kit

  const EventCalendarChipContext =
    createContext<EventCalendarChipContextValue<TData> | null>(null)

  /** The chip's subject; usable inside renderEvent content and chip children. */
  function useEventCalendarEventChip(): EventCalendarChipContextValue<TData> {
    const ctx = useContext(EventCalendarChipContext)
    if (!ctx) {
      throw new Error(
        "useEventCalendarEventChip must be used within <EventCalendarEvent>"
      )
    }
    return ctx
  }

  /**
   * The one interactive event element in every view. The wrapper owns a11y,
   * data attributes, selection and drag/resize wiring; content comes from
   * children, else renderEvent, else the built-in default.
   */
  function EventCalendarEvent({
    segment,
    className,
    render,
    children,
    preview = false,
    ...props
  }: EventCalendarEventProps<TData>): ReactElement {
    const instance = useEventCalendar()
    const viewConfig = useEventCalendarViewConfig()
    const { view } = useEventCalendarViewContext()
    const gestures = useEventCalendarGestures()
    const { settings } = instance
    const occurrence = segment.occurrence
    const event = occurrence.event

    const isSelectedRaw = useEventCalendarSelector<boolean>(
      (state) => state.selection.eventKeys.includes(occurrence.key),
      { calendar: instance }
    )
    const isDraggingRaw = useEventCalendarSelector<boolean>(
      (state) => state.drag?.occurrence.key === occurrence.key,
      { calendar: instance }
    )
    // reactive, unlike gestures.canResize: api.setInteractions({ resize })
    // must add/remove the handles without waiting for an unrelated re-render
    const resizeOn = useEventCalendarSelector<boolean>(
      (state) => state.interactions.resize,
      { calendar: instance }
    )
    // A preview clone must never inherit the source's selected/dragging state
    // (the drag key matches, which would dim the clone itself).
    const isSelected = preview ? false : isSelectedRaw
    const isDragging = preview ? false : isDraggingRaw
    // No timer: as fresh as the chip's last render. The server marks no chip.
    const isPast = useSyncExternalStore(
      subscribeToClock,
      () => occurrence.end.getTime() < Date.now(),
      onServer
    )

    const isBar =
      occurrence.allDay || spansMultipleDays(occurrence, settings.timeZone)
    const inTimeGrid =
      view === "week" ||
      view === "day" ||
      view === "days" ||
      view === "resource"
    const interactive = view !== "agenda" && !preview
    const timedBlock = inTimeGrid && !isBar
    const horizontalBar = isBar && !inTimeGrid
    // >= compactEventMinutes renders the stacked (title over time) layout, where
    // squeezed cascade columns fade-truncate instead of clipping into neighbors
    const stackedBlock =
      timedBlock &&
      (segment.endMin ?? 0) - (segment.startMin ?? 0) >=
        viewConfig.compactEventMinutes

    const defaultContent = (
      <>
        {/* leading dot for single-row chips (month cells, all-day bars); a
          time-grid block takes its color from the tinted surface instead, and
          in its stacked layout a dot would sit alone on the first line */}
        {!timedBlock && (
          <span
            aria-hidden
            data-slot="event-calendar-event-dot"
            // -me-0.5 tightens only the dot-to-title gap; the chip keeps gap-1.5
            className="-me-0.5 size-1.5 shrink-0 rounded-full bg-(--ec-event-color)"
          />
        )}
        {occurrence.isRecurring && (
          <RepeatIcon
            className="size-2.5 shrink-0 opacity-70"
            aria-hidden="true"
          />
        )}
        <span
          className={cn(
            "font-medium",
            stackedBlock ? EVENT_CALENDAR_FADE_TRUNCATE : "truncate"
          )}
        >
          {event.title}
        </span>
        {/* month cells are narrow: a compact never-shrinking start time keeps
          the title readable; grids show the full range */}
        {!occurrence.allDay &&
          segment.isStart &&
          (view === "month" ? (
            <span className="text-muted-foreground shrink-0">
              {format(
                toZoned(occurrence.start, settings.timeZone),
                settings.i18n.formats.eventTime,
                { locale: settings.locale }
              )}
            </span>
          ) : (
            <span
              className={cn(
                "text-muted-foreground hidden @[8rem]:inline",
                stackedBlock ? EVENT_CALENDAR_FADE_TRUNCATE : "truncate"
              )}
            >
              {settings.i18n.functions.formatEventTime(
                toZoned(occurrence.start, settings.timeZone),
                toZoned(occurrence.end, settings.timeZone),
                occurrence.allDay,
                { locale: settings.locale }
              )}
            </span>
          ))}
      </>
    )

    // Per-day time text for a multi-day event: "From 9:00 AM", "All day",
    // "Until 5:00 PM". Boundaries come from the occurrence vs segment.day, never
    // the packing flags - lane merging rewrites those on shared segments.
    const agendaTimeText = (() => {
      if (view !== "agenda") return ""
      if (occurrence.allDay) return settings.i18n.labels.allDay
      const dayStart = zonedStartOfDay(segment.day, settings.timeZone)
      const dayEnd = addDays(toZoned(dayStart, settings.timeZone), 1)
      const startsBefore = occurrence.start < dayStart
      const endsAfter = occurrence.end > dayEnd
      if (startsBefore && endsAfter) return settings.i18n.labels.allDay
      if (endsAfter) {
        return settings.i18n.labels.timeFrom(
          format(
            toZoned(occurrence.start, settings.timeZone),
            settings.i18n.formats.eventTime,
            { locale: settings.locale }
          )
        )
      }
      if (startsBefore) {
        return settings.i18n.labels.timeUntil(
          format(
            toZoned(occurrence.end, settings.timeZone),
            settings.i18n.formats.eventTime,
            { locale: settings.locale }
          )
        )
      }
      return settings.i18n.functions.formatEventTime(
        toZoned(occurrence.start, settings.timeZone),
        toZoned(occurrence.end, settings.timeZone),
        false,
        { locale: settings.locale }
      )
    })()

    // Agenda default row: time column, color-dot badge, plain title
    const agendaDefaultContent = (
      <>
        <span className="text-muted-foreground w-40 shrink-0 truncate tabular-nums">
          {agendaTimeText}
        </span>
        <span
          aria-hidden
          data-slot="event-calendar-agenda-dot"
          className="size-2 shrink-0 rounded-full bg-(--ec-event-color)"
        />
        <span className="truncate text-sm">{event.title}</span>
        {occurrence.isRecurring && (
          <RepeatIcon
            className="text-muted-foreground size-2.5 shrink-0"
            aria-hidden="true"
          />
        )}
      </>
    )

    // Memoized so a drag - which re-renders the lane on every pointer move -
    // never re-invokes the consumer's renderEvent per frame: a referentially
    // stable element lets React skip the custom subtree instead of flickering it.
    // The render fns are deps, so an inline arrow from the consumer defeats it.
    const { renderAgendaEvent, renderEvent } = viewConfig
    const customContent = useMemo(() => {
      const renderProps = { occurrence, segment, view, isDragging, isSelected }
      return view === "agenda"
        ? renderAgendaEvent?.(renderProps)
        : renderEvent?.(renderProps)
    }, [
      occurrence,
      segment,
      view,
      isDragging,
      isSelected,
      renderAgendaEvent,
      renderEvent,
    ])
    const content =
      children ??
      customContent ??
      (view === "agenda" ? agendaDefaultContent : defaultContent)

    const timeLabel = settings.i18n.functions.formatEventTime(
      toZoned(occurrence.start, settings.timeZone),
      toZoned(occurrence.end, settings.timeZone),
      occurrence.allDay,
      { locale: settings.locale }
    )
    // native hover tooltip text; a formatter returning undefined drops the title
    const label = settings.i18n.functions.formatEventLabel
      ? settings.i18n.functions.formatEventLabel(event.title, timeLabel)
      : `${event.title}, ${timeLabel}`

    // Optional styled tooltip (viewConfig.eventTooltip, default off). It replaces
    // the native title so the two never stack, and a preview never gets one. A
    // falsy renderEventTooltip result (including the false/"" of `cond && <node>`)
    // falls back to the label; an empty label leaves no content and skips it.
    const tooltipOpts =
      viewConfig.eventTooltip === true || !viewConfig.eventTooltip
        ? null
        : viewConfig.eventTooltip
    const tooltipContent =
      !preview && viewConfig.eventTooltip
        ? viewConfig.renderEventTooltip?.({
            occurrence,
            segment,
            view,
            label,
          }) || label
        : null
    const tooltipOn = Boolean(tooltipContent)

    const showResize =
      interactive && resizeOn && !event.readOnly && event.resizable !== false
    // Hover grip pill (mirrors the gantt bars) marking the resize direction.
    // Shown on compact sub-compactEventMinutes blocks too: the 1.5rem chip
    // min-height leaves edge room without colliding with the centered title.
    const grip = (
      <span
        aria-hidden
        data-slot="event-calendar-resize-grip"
        className={cn(
          "bg-foreground/40 rounded-full",
          timedBlock ? "h-0.5 w-2.5" : "h-2.5 w-0.5",
          viewConfig.classNames?.resizeGrip
        )}
      />
    )
    const resizeHandles = showResize && (
      <>
        {timedBlock && segment.isStart && (
          <span
            data-slot="event-calendar-resize-handle"
            data-edge="start"
            className={cn(
              "absolute inset-x-1 top-0 flex h-1.5 cursor-ns-resize items-center justify-center opacity-0 transition-opacity duration-150 group-hover/ec-event:opacity-100",
              viewConfig.classNames?.resizeHandle
            )}
            onPointerDown={(e) => gestures.beginResize(e, segment, "start")}
          >
            {grip}
          </span>
        )}
        {timedBlock && segment.isEnd && (
          <span
            data-slot="event-calendar-resize-handle"
            data-edge="end"
            className={cn(
              "absolute inset-x-1 bottom-0 flex h-1.5 cursor-ns-resize items-center justify-center opacity-0 transition-opacity duration-150 group-hover/ec-event:opacity-100",
              viewConfig.classNames?.resizeHandle
            )}
            onPointerDown={(e) => gestures.beginResize(e, segment, "end")}
          >
            {grip}
          </span>
        )}
        {(horizontalBar || (isBar && inTimeGrid)) && segment.isStart && (
          <span
            data-slot="event-calendar-resize-handle"
            data-edge="start"
            className={cn(
              "absolute inset-y-0 start-0 flex w-2 cursor-ew-resize items-center justify-center opacity-0 transition-opacity duration-150 group-hover/ec-event:opacity-100",
              viewConfig.classNames?.resizeHandle
            )}
            onPointerDown={(e) => gestures.beginResize(e, segment, "start")}
          >
            {grip}
          </span>
        )}
        {(horizontalBar || (isBar && inTimeGrid)) && segment.isEnd && (
          <span
            data-slot="event-calendar-resize-handle"
            data-edge="end"
            className={cn(
              "absolute inset-y-0 end-0 flex w-2 cursor-ew-resize items-center justify-center opacity-0 transition-opacity duration-150 group-hover/ec-event:opacity-100",
              viewConfig.classNames?.resizeHandle
            )}
            onPointerDown={(e) => gestures.beginResize(e, segment, "end")}
          >
            {grip}
          </span>
        )}
      </>
    )

    const colorStyle: EventColorStyle = {
      "--ec-event-color": event.color ?? "var(--color-primary)",
    }
    const defaultProps = {
      type: CHIP_BUTTON_TYPE,
      "data-slot": "event-calendar-event",
      "data-view": view,
      "data-all-day": occurrence.allDay || undefined,
      "data-recurring": occurrence.isRecurring || undefined,
      "data-selected": isSelected || undefined,
      "data-dragging": isDragging || undefined,
      "data-preview": preview || undefined,
      "data-past": isPast || undefined,
      title: preview || tooltipOn ? undefined : label,
      "aria-label":
        settings.i18n.functions.formatEventAriaLabel?.(
          event.title,
          timeLabel,
          segment.continuesBefore || segment.continuesAfter
        ) ??
        `${event.title}, ${timeLabel}${
          segment.continuesBefore || segment.continuesAfter
            ? `, ${settings.i18n.labels.continues}`
            : ""
        }`,
      // A background tint alone conveys selection, so the chip is a real toggle
      // wherever it is interactive (agenda rows never select, previews are inert).
      "aria-pressed": interactive ? isSelected : undefined,
      "aria-hidden": preview || undefined,
      tabIndex: preview ? -1 : undefined,
      style: colorStyle,
      onPointerDown: (e: React.PointerEvent) => {
        e.stopPropagation()
        // suppress the trailing slot-create click when this press yields no drag
        markChipPress()
        if (interactive) gestures.beginMove(e, segment)
      },
      onClick: (e: React.MouseEvent) => {
        e.stopPropagation()
        if (wasRecentDrag()) return
        // consumer first: e.preventDefault() opts out of built-in selection
        settings.onEventClick?.(occurrence, e)
        // the agenda is a read-only list: a click never selects/focuses a row
        if (e.defaultPrevented || view === "agenda") return
        instance.api.selectEvent(occurrence.key)
      },
      onDoubleClick: (e: React.MouseEvent) => {
        e.stopPropagation()
        settings.onEventDoubleClick?.(occurrence, e)
      },
      className: cn(
        "group/ec-event text-foreground relative flex w-full min-w-0 cursor-pointer touch-none items-center overflow-hidden text-start select-none",
        "focus-visible:ring-ring/50 outline-none focus-visible:ring-2",
        preview && "pointer-events-none",
        view === "agenda"
          ? // plain list row: color lives in the dot badge, not a tinted pill;
            // hover AND selection surfaces are owned by the agenda row wrapper
            "gap-3 rounded-md text-sm"
          : cn(
              // @container removes intrinsic sizing; only grid chips are containers
              // py-1: room above/below inline badges (attendee pill etc.)
              "@container gap-1.5 rounded-sm px-1.5 py-1 leading-normal",
              // soft tint + inset ring, not an accent border: legible on both themes
              "bg-(--ec-event-color)/15 hover:bg-(--ec-event-color)/25",
              // a flat tint reads darker on a dark surface, so lift it there
              "dark:bg-(--ec-event-color)/20 dark:hover:bg-(--ec-event-color)/30",
              "inset-ring inset-ring-(--ec-event-color)/15",
              // inside the chip: at the first and the last hour the scroller
              // would clip a ring around it
              "focus-visible:ring-inset",
              "transition-[background-color,box-shadow] duration-150",
              "data-dragging:opacity-40",
              "data-selected:bg-(--ec-event-color)/30 data-selected:inset-ring-(--ec-event-color)/40",
              segment.continuesBefore && "rounded-s-none",
              segment.continuesAfter && "rounded-e-none"
            ),
        viewConfig.classNames?.event,
        className
      ),
      children: (
        <>
          {content}
          {resizeHandles}
        </>
      ),
    }

    const chip = useRender({
      defaultTagName: "button",
      render,
      props: mergeProps<"button">(defaultProps, props),
    })

    return (
      <EventCalendarChipContext.Provider
        value={{ occurrence, segment, isDragging, isSelected }}
      >
        {tooltipOn ? (
          <TooltipProvider delay={tooltipOpts?.delay ?? 600}>
            <Tooltip>
              <TooltipTrigger render={chip} />
              <TooltipContent
                side={tooltipOpts?.side ?? "top"}
                className={viewConfig.classNames?.eventTooltip}
              >
                {tooltipContent}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : (
          chip
        )}
      </EventCalendarChipContext.Provider>
    )
  }

  return { EventCalendarEvent, useEventCalendarEventChip }
}

const defaultEventCalendarChip = createEventCalendarChip({
  ...defaultEventCalendarCore,
  ...defaultEventCalendarGestures,
})
const { EventCalendarEvent, useEventCalendarEventChip } =
  defaultEventCalendarChip
/** The kit the default views are bound to. */
const defaultEventCalendarViewKit: EventCalendarViewKit<DataObject> = {
  ...defaultEventCalendarCore,
  ...defaultEventCalendarGestures,
  ...defaultEventCalendarChip,
}

export {
  createEventCalendarChip,
  defaultEventCalendarViewKit,
  EVENT_CALENDAR_COLORS,
  EVENT_CALENDAR_FADE_TRUNCATE,
  EVENT_CALENDAR_GHOST,
  EVENT_CALENDAR_SCROLL_RING,
  EVENT_CALENDAR_SLOT_DRAFT,
  EventCalendarEvent,
  useEventCalendarEventChip,
}
export type {
  EventCalendarChipParts,
  EventCalendarViewKit,
  EventCalendarChipContextValue,
  EventCalendarEventProps,
}
