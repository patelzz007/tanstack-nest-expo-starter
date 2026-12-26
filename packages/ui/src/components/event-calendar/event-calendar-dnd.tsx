import {
  defaultEventCalendarCore,
  type EventCalendarCore,
} from "@repo/ui/components/event-calendar/event-calendar"
import { useCallback, useEffect, useMemo } from "react"
import { type EventCalendarInstance } from "@repo/ui/components/event-calendar/event-calendar"
import {
  asHtmlElement,
  queryHtmlElements,
  snapMinutes,
  toZoned,
  zonedStartOfDay,
} from "@repo/ui/components/event-calendar/event-calendar-lib"
import type {
  EventCalendarOccurrence,
  EventCalendarProposedUpdate,
  EventCalendarSegment,
} from "@repo/ui/components/event-calendar/event-calendar-types"
import { addDays, addMinutes, differenceInCalendarDays } from "date-fns"

/**
 * Activation policy (dnd-kit parity where proven):
 * mouse move 5px before a drag starts (below = click), create 4px;
 * touch long-press 250ms with 5px tolerance (movement past tolerance
 * before the delay cancels the drag so taps stay taps).
 */
const EVENT_CALENDAR_ACTIVATION = Object.freeze({
  moveDistancePx: 5,
  createDistancePx: 4,
  touchDelayMs: 250,
  touchTolerancePx: 5,
  autoScrollEdgePx: 48,
  autoScrollMaxStepPx: 15,
})

type GestureKind = "move" | "resize-start" | "resize-end" | "create"

interface TimeColumnRect {
  day: Date
  rect: DOMRect
  boundsStartMin: number
  boundsEndMin: number
  resourceId?: string
}

interface DayCellRect {
  day: Date
  rect: DOMRect
}

interface Surface {
  /** Minute-precise day columns (week/day/days) or resource columns. */
  columns: TimeColumnRect[]
  /** Day-precise cells (month grid, all-day row). */
  cells: DayCellRect[]
  /** The scroll container, when the surface has one. */
  scroller: {
    element: HTMLElement
    /**
     * Viewport rect captured ONCE at gesture start. The scroll container does
     * not move on screen while a pointer drag is captured (auto-scroll changes
     * its scrollTop, not its box), so reusing this avoids a per-pointermove
     * getBoundingClientRect - that read forces a synchronous full-document
     * reflow, which is cheap on a bare demo page but ~200ms on a long docs page
     * (big prop tables re-lay-out on every flush), turning drag into a slideshow.
     */
    rect: DOMRect
  } | null
  viewportStartScrollTop: number
  /**
   * Live scrollTop, seeded from the start value and advanced by auto-scroll
   * itself. Tracking it here lets pointerMinutes read a number instead of the
   * DOM `scrollTop` property every move (another forced reflow).
   */
  scrollTop: number
}

/** Module flag so chip onClick can ignore the click that ends a drag. */
let lastGestureEndedAt = 0
function wasRecentDrag(): boolean {
  return performance.now() - lastGestureEndedAt < 250
}

/**
 * A press that started on an event chip. Slot-create clicks consult this so a
 * refused drag (e.g. a locked chip that never registers a gesture) whose
 * trailing native click retargets to the empty grid does NOT open a create
 * dialog. Refreshed on release so it covers long presses; the chip's own
 * click-to-edit is unaffected (only grid slot-clicks check it).
 */
let lastChipPressAt = 0
function markChipPress(): void {
  lastChipPressAt = performance.now()
  window.addEventListener(
    "pointerup",
    () => {
      lastChipPressAt = performance.now()
    },
    { once: true, capture: true }
  )
}
function wasRecentChipPress(): boolean {
  return performance.now() - lastChipPressAt < 300
}

/**
 * Registry of in-flight gesture cancels. A gesture measures its surface (day
 * columns and cells) once at activation and then lives on window listeners, so
 * the CALENDAR - not the chip, chips legitimately unmount mid-gesture (lane
 * repacking, a "+N more" popover closing) - is what must be able to abort it.
 * Cancel fully reverts: listeners, overlays and the body drag state all clear,
 * and no update is committed.
 */
const activeGestureCancels = new Set<() => void>()

/** Cancel (and fully revert) every in-flight event calendar pointer gesture. */
function cancelActiveEventCalendarGestures(): void {
  for (const cancel of [...activeGestureCancels]) cancel()
}

/**
 * Mounted-consumer count for the gestures hook. Every chip holds one, so only
 * the LAST consumer leaving means the calendar itself is gone; aborting when
 * any single chip unmounts would kill a drag the user is still holding.
 */
let gestureConsumers = 0

/**
 * Snap a translate offset to the device pixel grid. The cursor-following
 * overlays (carry clone, drop hint) are their own `will-change: transform`
 * compositing layers: the GPU rasterizes their text once and repositions that
 * texture each frame, so a subpixel translate (getBoundingClientRect and raw
 * clientX/Y are routinely fractional) resamples the texture and blurs the
 * text. Rounding each offset to a whole device pixel lands the layer on the
 * grid so glyphs stay crisp, without giving up the per-frame GPU transform.
 */
function snapToPixel(value: number): number {
  // only pointer handlers call this, so there is always a window
  const dpr = window.devicePixelRatio || 1
  return Math.round(value * dpr) / dpr
}

function collectSurface(
  origin: HTMLElement,
  fallbackRoot: HTMLElement | null
): Surface {
  // A gesture from a portaled surface (the "+N more" popover) has no calendar
  // ancestor, so fall back to the root the host registered on the instance.
  const root =
    asHtmlElement(origin.closest("[data-slot=event-calendar-time-grid]")) ??
    asHtmlElement(origin.closest("[data-slot=event-calendar-resource-view]")) ??
    asHtmlElement(origin.closest("[data-slot=event-calendar-month-view]")) ??
    asHtmlElement(origin.closest("[data-slot=event-calendar]")) ??
    fallbackRoot

  const columns: TimeColumnRect[] = []
  const cells: DayCellRect[] = []
  if (root) {
    for (const el of queryHtmlElements(root, "[data-ec-day]")) {
      const day = new Date(Number(el.dataset.ecDay))
      if (el.dataset.ecBoundsStart !== undefined) {
        columns.push({
          day,
          rect: el.getBoundingClientRect(),
          boundsStartMin: Number(el.dataset.ecBoundsStart),
          boundsEndMin: Number(el.dataset.ecBoundsEnd),
          resourceId: el.dataset.ecResource,
        })
      } else {
        cells.push({ day, rect: el.getBoundingClientRect() })
      }
    }
  }
  const viewport =
    asHtmlElement(root?.querySelector("[data-slot=scroll-area-viewport]")) ??
    null
  const viewportStartScrollTop = viewport?.scrollTop ?? 0
  return {
    columns,
    cells,
    scroller: viewport
      ? { element: viewport, rect: viewport.getBoundingClientRect() }
      : null,
    viewportStartScrollTop,
    scrollTop: viewportStartScrollTop,
  }
}

function findColumn(
  surface: Surface,
  clientX: number
): TimeColumnRect | undefined {
  const scrollAdjusted = surface.columns
  let best: TimeColumnRect | undefined
  for (const col of scrollAdjusted) {
    if (clientX >= col.rect.left && clientX < col.rect.right) return col
    if (!best) best = col
    // clamp to nearest horizontal column
    const bestDist = Math.min(
      Math.abs(clientX - best.rect.left),
      Math.abs(clientX - best.rect.right)
    )
    const dist = Math.min(
      Math.abs(clientX - col.rect.left),
      Math.abs(clientX - col.rect.right)
    )
    if (dist < bestDist) best = col
  }
  return best
}

function findCell(
  surface: Surface,
  x: number,
  y: number
): DayCellRect | undefined {
  return surface.cells.find(
    (cell) =>
      x >= cell.rect.left &&
      x < cell.rect.right &&
      y >= cell.rect.top &&
      y < cell.rect.bottom
  )
}

function pointerMinutes(
  surface: Surface,
  col: TimeColumnRect,
  clientY: number
): number {
  const scrollDelta = surface.scrollTop - surface.viewportStartScrollTop
  const boundsMinutes = col.boundsEndMin - col.boundsStartMin
  const pxPerMinute = col.rect.height / Math.max(1, boundsMinutes)
  const y = clientY - col.rect.top + scrollDelta
  return col.boundsStartMin + y / pxPerMinute
}

type BeginGestureConfig<TData extends object> = {
  instance: EventCalendarInstance<TData>
  origin: HTMLElement
  startEvent: PointerEvent
  /**
   * Consumer classNames for the engine's vanilla-DOM overlays (carry clone,
   * validation hint pill), forwarded by the gestures hook - the engine itself
   * must never import from the React chip module.
   */
  ui: {
    dragCarry?: string
    dragCarryInvalid?: string
    dropHint?: string
  }
} & (
  | { kind: "create"; createDay: Date; createAllDay: boolean }
  | {
      kind: Exclude<GestureKind, "create">
      segment: EventCalendarSegment<TData>
    }
)

/** Where the pointer currently says the event (or new slot) should land. */
interface Proposal {
  start: Date
  end: Date
  allDay: boolean
  dayGranular: boolean
  resourceId?: string
}

/** The pointer gestures a calendar surface or chip can start. */
interface EventCalendarGestures<TData extends object> {
  beginMove: (
    e: React.PointerEvent,
    segment: EventCalendarSegment<TData>
  ) => void
  beginResize: (
    e: React.PointerEvent,
    segment: EventCalendarSegment<TData>,
    edge: "start" | "end"
  ) => void
  beginCreate: (e: React.PointerEvent, day: Date, allDay: boolean) => void
  canDrag: (segment: EventCalendarSegment<TData>) => boolean
  canResize: (segment: EventCalendarSegment<TData>) => boolean
}

interface EventCalendarGestureParts<TData extends object> {
  useEventCalendarGestures: () => EventCalendarGestures<TData>
}

/** Builds the gesture hook for one calendar. */
function createEventCalendarGestures<TData extends object>(
  kit: EventCalendarCore<TData>
): EventCalendarGestureParts<TData> {
  const { useEventCalendar, useEventCalendarViewConfig } = kit

  /**
   * A move/resize was refused (locked, per-event disabled, or interaction off).
   * Rather than silently swallow the press, track the pointer: once it crosses
   * the activation threshold - i.e. the user genuinely tried to drag - show a
   * not-allowed cursor and broadcast once via onDragBlocked so the consumer can
   * explain it. The calendar picks no message. Fires at most once per gesture.
   */
  function beginBlockedGesture<TData extends object>(
    instance: EventCalendarInstance<TData>,
    startEvent: PointerEvent,
    segment: EventCalendarSegment<TData>,
    gesture: "move" | "resize"
  ) {
    const startX = startEvent.clientX
    const startY = startEvent.clientY
    const activation = {
      ...EVENT_CALENDAR_ACTIVATION,
      ...instance.settings.activation,
    }
    const event = segment.occurrence.event
    const reason: "readOnly" | "disabled" | "interactions-off" = event.readOnly
      ? "readOnly"
      : (gesture === "move" ? event.draggable : event.resizable) === false
        ? "disabled"
        : "interactions-off"
    const pointerId = startEvent.pointerId
    let activated = false
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId || activated) return
      if (
        Math.hypot(e.clientX - startX, e.clientY - startY) <
        activation.moveDistancePx
      ) {
        return
      }
      activated = true
      document.body.style.cursor = "not-allowed"
      // body class alongside the inline cursor so consumer CSS can restyle or
      // detect the blocked-drag state (mirrors "ec-dragging")
      document.body.classList.add("ec-drag-blocked")
      // only now is there anything to get stuck: focus loss means the release
      // may never be delivered, leaving the cursor not-allowed document-wide
      window.addEventListener("blur", cleanup)
      instance.settings.onDragBlocked?.(segment.occurrence, { gesture, reason })
    }
    // removes every listener that could call it, so it runs once
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onRelease)
      window.removeEventListener("pointercancel", onRelease)
      window.removeEventListener("blur", cleanup)
      if (activated) {
        document.body.style.cursor = ""
        document.body.classList.remove("ec-drag-blocked")
        // the pointer travelled: suppress the trailing click so the event's own
        // dialog does not open on top of the rejection message
        lastGestureEndedAt = performance.now()
      }
    }
    // only the pointer that started the press may end it: a second finger
    // lifting must not clear the not-allowed cursor out from under it
    const onRelease = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      cleanup()
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onRelease)
    window.addEventListener("pointercancel", onRelease)
  }

  function beginGesture<TData extends object>(
    config: BeginGestureConfig<TData>
  ) {
    const { instance, kind, origin, startEvent, ui } = config
    const { settings, internals, api } = instance
    const timeZone = settings.timeZone
    const snap = settings.snapDuration
    // per-calendar tuning shallow-merged over the module defaults
    const activation = { ...EVENT_CALENDAR_ACTIVATION, ...settings.activation }
    const startX = startEvent.clientX
    const startY = startEvent.clientY
    const pointerId = startEvent.pointerId
    // Resolved once: the chip can be re-rendered away mid-gesture. A gesture
    // from a portaled surface (the "+N more" popover) has no calendar ancestor,
    // so fall back to the registered root - same reason as collectSurface.
    const announcer =
      asHtmlElement(
        origin
          .closest("[data-slot=event-calendar]")
          ?.querySelector("[data-slot=event-calendar-announcer]")
      ) ??
      asHtmlElement(
        internals
          .getRootEl()
          ?.querySelector("[data-slot=event-calendar-announcer]")
      )

    const isTouch = startEvent.pointerType === "touch"
    // resize activates immediately on precise pointers; on touch it waits for
    // the same long-press as a move, so a finger landing on the (invisible on
    // touch) handle strip can never start a resize the user never asked for.
    // A measured surface is what makes the gesture active.
    let surface: Surface | null =
      kind.startsWith("resize") && !isTouch
        ? collectSurface(origin, internals.getRootEl())
        : null
    let rafScroll: number | null = null
    let lastProposalKey = ""
    let touchTimer: ReturnType<typeof setTimeout> | null = null
    let hintEl: HTMLDivElement | null = null
    let lastValid = true
    // Drag-create anchor minute, frozen at the first proposal: re-deriving it
    // from the stale startY client coordinate + the CURRENT scroll delta would
    // make the anchor drift with auto-scroll instead of staying pinned.
    let createAnchorMin: number | null = null
    let lastPointer: PointerEvent = startEvent

    const occurrence =
      config.kind === "create" ? undefined : config.segment.occurrence
    const isBar = occurrence
      ? occurrence.allDay ||
        occurrence.end.getTime() - occurrence.start.getTime() >
          24 * 60 * 60 * 1000
      : false

    // Preserve the grab offset so the event does not jump to the pointer
    let grabOffsetMin = 0
    /**
     * The grabbed CHIP, not the whole occurrence. A cross-midnight event renders
     * one chip per day, so the offset above is measured in the grabbed chip's own
     * day frame (mixing the two frames jumps a tail chip a full day on grab) and
     * these two carry that chip back to the occurrence. For a chip that fits in
     * one day the lead is 0 and the duration is the occurrence's, i.e. unchanged.
     */
    let grabLeadMs = 0
    let grabSegDurationMs = occurrence
      ? occurrence.end.getTime() - occurrence.start.getTime()
      : 0
    /**
     * Which day of a multi-day bar was grabbed. Without it the day-granular move
     * slides the bar's START under the pointer, so a Mon-Fri bar grabbed on
     * Wednesday teleports two days forward on the first nudge.
     */
    let grabDayOffset = 0

    const activationDistance =
      kind === "create"
        ? activation.createDistancePx
        : activation.moveDistancePx

    // Each gesture keeps its own cursor: a resize must stay ns/ew-resize for
    // the whole drag (flipping to grabbing reads as a move) - vertical for
    // timed blocks, horizontal for day-granular bars. Moves grab.
    const gestureCursor = kind.startsWith("resize")
      ? isBar
        ? "ew-resize"
        : "ns-resize"
      : "grabbing"
    const setBodyDragging = (on: boolean, invalid = false) => {
      document.body.classList.toggle("ec-dragging", on)
      document.body.style.cursor = on
        ? invalid
          ? "not-allowed"
          : gestureCursor
        : ""
      document.body.style.userSelect = on ? "none" : ""
      if (!on) document.body.style.removeProperty("-webkit-user-select")
    }

    // only reached while there is no surface yet
    const activate = (): Surface => {
      // armed with the gesture, not with the press: a press that never activates
      // holds no drag state, no overlay and no body class to strand
      window.addEventListener("blur", onWindowBlur)
      const measured = collectSurface(origin, internals.getRootEl())
      surface = measured
      if (kind === "move" && occurrence) {
        const grabCell = findCell(measured, startX, startY)
        if (grabCell) {
          const originDay = zonedStartOfDay(occurrence.start, timeZone)
          // end is exclusive, so step back an instant for the last covered day
          const lastDay = zonedStartOfDay(
            new Date(
              Math.max(occurrence.end.getTime() - 1, occurrence.start.getTime())
            ),
            timeZone
          )
          const offset = differenceInCalendarDays(
            zonedStartOfDay(grabCell.day, timeZone),
            originDay
          )
          // A gesture from the "+N more" popover grabs over whatever cell that
          // floating surface happens to cover, so only a day the event actually
          // spans can be the grabbed day.
          if (
            offset >= 0 &&
            offset <= differenceInCalendarDays(lastDay, originDay)
          ) {
            grabDayOffset = offset
          }
        }
        if (!isBar) {
          const col = findColumn(measured, startX)
          if (col) {
            const colDayStart = zonedStartOfDay(col.day, timeZone)
            const segStartMs = Math.max(
              occurrence.start.getTime(),
              colDayStart.getTime()
            )
            grabLeadMs = segStartMs - occurrence.start.getTime()
            grabSegDurationMs =
              Math.min(
                occurrence.end.getTime(),
                addDays(colDayStart, 1).getTime()
              ) - segStartMs
            grabOffsetMin =
              pointerMinutes(measured, col, startY) -
              (segStartMs - colDayStart.getTime()) / 60000
          }
        }
      }
      setBodyDragging(true)
      createCarry()
      return measured
    }

    /** The slot a drag-create covers: whole days, or minutes in one column. */
    const proposeSlot = (
      measured: Surface,
      e: PointerEvent,
      createDay: Date,
      createAllDay: boolean
    ): Proposal => {
      const col = findColumn(measured, startX)
      if (createAllDay || !col) {
        const anchor = zonedStartOfDay(createDay, timeZone)
        const cell = findCell(measured, e.clientX, e.clientY)
        const target = cell ? zonedStartOfDay(cell.day, timeZone) : anchor
        const start = anchor <= target ? anchor : target
        const end = addDays(anchor <= target ? target : anchor, 1)
        return { start, end, allDay: true, dayGranular: true }
      }
      createAnchorMin ??= snapMinutes(
        pointerMinutes(measured, col, startY),
        snap
      )
      const anchorMin = createAnchorMin
      const curMin = snapMinutes(pointerMinutes(measured, col, e.clientY), snap)
      const lo = Math.max(col.boundsStartMin, Math.min(anchorMin, curMin))
      const hi = Math.min(
        col.boundsEndMin,
        Math.max(anchorMin, curMin, lo + snap)
      )
      const dayStart = zonedStartOfDay(col.day, timeZone)
      return {
        start: addMinutes(dayStart, lo),
        end: addMinutes(dayStart, hi),
        allDay: false,
        dayGranular: false,
        resourceId: col.resourceId,
      }
    }

    /** The new timing of a moved or resized occurrence; null = keep the last. */
    const proposeEdit = (
      measured: Surface,
      e: PointerEvent,
      edited: EventCalendarOccurrence<TData>
    ): Proposal | null => {
      const durationMs = edited.end.getTime() - edited.start.getTime()

      // ---- day-granularity: month cells and bars in the all-day row
      const overCell = findCell(measured, e.clientX, e.clientY)
      // absent exactly when the surface has no time columns (month grid)
      const col = findColumn(measured, e.clientX)

      // A timed event dropped on the all-day lane (a day cell inside a surface
      // that also has time columns) converts to a full-day event on that day.
      if (kind === "move" && !isBar && col && overCell) {
        const targetDay = zonedStartOfDay(overCell.day, timeZone)
        return {
          start: targetDay,
          end: addDays(targetDay, 1),
          allDay: true,
          dayGranular: true,
        }
      }

      if (!col || (isBar && overCell)) {
        const cell = overCell ?? findCell(measured, startX, startY)
        if (!cell) return null
        const targetDay = zonedStartOfDay(cell.day, timeZone)
        if (kind === "move") {
          const originDay = zonedStartOfDay(edited.start, timeZone)
          // minus the grabbed day: the bar follows the pointer by the distance
          // travelled, it does not re-anchor its start under the pointer
          const delta =
            differenceInCalendarDays(targetDay, originDay) - grabDayOffset
          const start = addDays(toZoned(edited.start, timeZone), delta)
          return {
            start,
            end: new Date(start.getTime() + durationMs),
            allDay: edited.allDay,
            dayGranular: true,
          }
        }
        // bar edge resize: day granularity
        if (kind === "resize-start") {
          const time =
            edited.start.getTime() -
            zonedStartOfDay(edited.start, timeZone).getTime()
          const start = new Date(targetDay.getTime() + time)
          if (start >= edited.end) return null
          return {
            start,
            end: edited.end,
            allDay: edited.allDay,
            dayGranular: true,
          }
        }
        const time = edited.allDay
          ? 0
          : edited.end.getTime() -
            zonedStartOfDay(edited.end, timeZone).getTime()
        const end = edited.allDay
          ? addDays(targetDay, 1)
          : new Date(addDays(targetDay, time > 0 ? 0 : 1).getTime() + time)
        if (end <= edited.start) return null
        return {
          start: edited.start,
          end,
          allDay: edited.allDay,
          dayGranular: true,
        }
      }

      // Moving an all-day bar into the time track turns it into a timed event. A
      // resize has no minute to take from there, so it keeps the last all-day
      // proposal instead of silently converting.
      if (edited.allDay && kind !== "move") return null

      // ---- minute-granularity: time-grid columns
      const dayStart = zonedStartOfDay(col.day, timeZone)
      const rawMin = pointerMinutes(measured, col, e.clientY)

      if (kind === "move") {
        const newStartMin = snapMinutes(rawMin - grabOffsetMin, snap)
        // the clamp keeps the grabbed CHIP inside the column it is over; the
        // lead then carries the rest of a cross-midnight occurrence with it
        const chipDurationMin = Math.round(grabSegDurationMs / 60000)
        const clamped = Math.min(
          Math.max(newStartMin, col.boundsStartMin),
          col.boundsEndMin - chipDurationMin
        )
        const start = new Date(
          addMinutes(dayStart, clamped).getTime() - grabLeadMs
        )
        return {
          start,
          end: new Date(start.getTime() + durationMs),
          allDay: false,
          dayGranular: false,
          resourceId: col.resourceId,
        }
      }

      const min = snapMinutes(rawMin, snap)
      // Both endpoints expressed in the POINTED column's day coordinates.
      // Anchoring each endpoint to its OWN day breaks cross-midnight events:
      // a 23:30 pointer in the start day's column would apply 1410 minutes to
      // the end's next-day anchor and jump the end a full day late (and a
      // midnight-ending event computes occEndMin 0 against its own day).
      const occStartMinInCol = Math.round(
        (edited.start.getTime() - dayStart.getTime()) / 60000
      )
      const occEndMinInCol = Math.round(
        (edited.end.getTime() - dayStart.getTime()) / 60000
      )
      // each clamp stops one snap short of the other edge, so the range cannot
      // invert
      if (kind === "resize-start") {
        const clamped = Math.min(
          Math.max(min, col.boundsStartMin),
          Math.min(occEndMinInCol - snap, col.boundsEndMin)
        )
        const start = addMinutes(dayStart, clamped)
        return { start, end: edited.end, allDay: false, dayGranular: false }
      }
      const clamped = Math.max(
        Math.min(min, col.boundsEndMin),
        Math.max(occStartMinInCol + snap, col.boundsStartMin)
      )
      const end = addMinutes(dayStart, clamped)
      return { start: edited.start, end, allDay: false, dayGranular: false }
    }

    /** False when this proposal is the one already applied. */
    const isNewProposal = (proposal: Proposal): boolean => {
      const key = `${proposal.start.getTime()}-${proposal.end.getTime()}-${proposal.allDay}-${proposal.resourceId ?? ""}`
      if (key === lastProposalKey) return false
      lastProposalKey = key
      return true
    }

    const applyProposal = (measured: Surface, e: PointerEvent) => {
      if (config.kind === "create") {
        const proposal = proposeSlot(
          measured,
          e,
          config.createDay,
          config.createAllDay
        )
        if (!isNewProposal(proposal)) return
        const draft = { ...proposal, view: instance.getState().view }
        if (settings.canSelectSlot && !settings.canSelectSlot(draft)) return
        internals.setSlotDraft(draft)
        return
      }
      const edited = config.segment.occurrence
      const proposal = proposeEdit(measured, e, edited)
      if (!proposal || !isNewProposal(proposal)) return
      const update: EventCalendarProposedUpdate<TData> = {
        event: edited.event,
        occurrence: edited,
        ...proposal,
        source: config.kind === "move" ? "drag" : config.kind,
      }
      const valid = settings.canDropEvent ? settings.canDropEvent(update) : true
      lastValid = valid
      setBodyDragging(true, !valid)
      internals.setDrag({
        kind: config.kind,
        occurrence: edited,
        proposedStart: proposal.start,
        proposedEnd: proposal.end,
        proposedAllDay: proposal.allDay,
        proposedDayGranular: proposal.dayGranular,
        proposedResourceId: proposal.resourceId,
        valid,
      })
    }

    // Cursor-attached carry clone for MOVE gestures: the event travels freely
    // with the pointer, like an absolutely positioned overlay, while the
    // in-grid ghost renders only a faint dashed placeholder at the snapped
    // drop slot (EVENT_CALENDAR_GHOST.move). Vanilla DOM: cloned once at
    // activation, transformed per pointermove, zero React work per frame.
    let carryEl: HTMLDivElement | null = null
    let carryDX = 0
    let carryDY = 0
    const CARRY_CLASS =
      "bg-background pointer-events-none fixed top-0 left-0 z-100 overflow-hidden rounded-sm opacity-90 shadow-md will-change-transform" +
      (ui.dragCarry ? " " + ui.dragCarry : "")
    const CARRY_INVALID_CLASS =
      `${CARRY_CLASS} ring-destructive/60 ring-1` +
      (ui.dragCarryInvalid ? " " + ui.dragCarryInvalid : "")

    const createCarry = () => {
      if (kind !== "move") return
      const chip =
        asHtmlElement(origin.closest("[data-slot=event-calendar-event]")) ??
        origin
      const rect = chip.getBoundingClientRect()
      // The clone is re-parented to <body>, escaping the calendar's inherited
      // font-size, so copy the source chip's resolved type - this keeps the carry
      // matching the grid at any consumer text scale (e.g. root text-sm).
      const chipFont = getComputedStyle(chip)
      carryDX = startX - rect.left
      carryDY = startY - rect.top
      carryEl = document.createElement("div")
      carryEl.setAttribute("data-slot", "event-calendar-drag-carry")
      carryEl.setAttribute("aria-hidden", "true")
      carryEl.className = CARRY_CLASS
      carryEl.style.width = `${rect.width}px`
      carryEl.style.height = `${rect.height}px`
      carryEl.style.fontSize = chipFont.fontSize
      carryEl.style.lineHeight = chipFont.lineHeight
      carryEl.style.transform = `translate3d(${snapToPixel(rect.left)}px, ${snapToPixel(rect.top)}px, 0)`
      // a deep clone, like cloneNode(true), but typed as the node it copies
      const clone = document.importNode(chip, true)
      clone.removeAttribute("data-dragging")
      clone.style.width = "100%"
      clone.style.height = "100%"
      carryEl.appendChild(clone)
      document.body.appendChild(carryEl)
    }

    const positionCarry = (e: PointerEvent) => {
      if (!carryEl) return
      carryEl.style.transform = `translate3d(${snapToPixel(e.clientX - carryDX)}px, ${snapToPixel(e.clientY - carryDY)}px, 0)`
      const cls = lastValid ? CARRY_CLASS : CARRY_INVALID_CLASS
      if (carryEl.className !== cls) carryEl.className = cls
    }

    // Cursor-following validation hint, visible ONLY while the proposal is
    // rejected (canDropEvent / bounds). Vanilla DOM: zero React work per frame;
    // pairs with the not-allowed cursor and the ghost's destructive marking.
    const updateHint = (e: PointerEvent) => {
      if (lastValid) {
        hintEl?.remove()
        hintEl = null
        return
      }
      if (!hintEl) {
        hintEl = document.createElement("div")
        hintEl.setAttribute("data-slot", "event-calendar-drop-hint")
        // physical left-0 anchor: translate3d positions in physical clientX
        // coordinates, so a logical start-0 anchor would fling it off-screen
        // in RTL documents
        hintEl.className =
          "bg-background text-destructive border-destructive/40 pointer-events-none fixed top-0 left-0 z-100 rounded-md border px-2 py-0.5 text-xs font-medium shadow-sm" +
          (ui.dropHint ? " " + ui.dropHint : "")
        hintEl.textContent = settings.i18n.labels.dropNotAllowed
        document.body.appendChild(hintEl)
      }
      hintEl.style.transform = `translate3d(${snapToPixel(e.clientX + 12)}px, ${snapToPixel(e.clientY + 16)}px, 0)`
    }

    const autoScroll = (measured: Surface, e: PointerEvent) => {
      if (!measured.scroller) return
      // Cached rect (see Surface.scroller) - never getBoundingClientRect per
      // move; the box is stable while the pointer is captured.
      const { element, rect } = measured.scroller
      const edge = activation.autoScrollEdgePx
      const step = activation.autoScrollMaxStepPx
      let delta = 0
      /**
       * The scroller wraps the time track ONLY - the day headers and the all-day
       * row sit above it, outside the box - so its top edge is a hard floor. A
       * pointer above that floor is over one of those rows, and both are drop
       * targets in their own right (a bar moving across dates, a timed chip
       * lifted onto the all-day lane to convert it); they are already fully
       * visible, so reaching them is never a request to scroll. Without the
       * floor, "past the top edge" is true on every single move of a horizontal
       * all-day drag and the track pans out from under a gesture that only wants
       * to change the date - fast, because the proximity ratio grows past 1 the
       * further above the box the pointer sits.
       *
       * Below the track there is no such row, so overshooting the bottom keeps
       * scrolling - that is how a grid is normally asked to keep going - but the
       * eased speed is capped at one step per frame for the same reason.
       */
      if (e.clientY >= rect.top) {
        if (e.clientY < rect.top + edge) {
          delta = -step * ((rect.top + edge - e.clientY) / edge)
        } else if (e.clientY > rect.bottom - edge) {
          delta = step * Math.min(1, (e.clientY - (rect.bottom - edge)) / edge)
        }
      }
      if (rafScroll) cancelAnimationFrame(rafScroll)
      if (delta !== 0) {
        const tick = () => {
          // Write-then-readback: the browser clamps scrollTop at the scroll
          // extent, so mirror only the APPLIED delta - otherwise parking the
          // pointer in the edge zone at the limit keeps inflating the tracked
          // value past reality and poisons every later minute mapping. When
          // parked (nothing applied), stop the loop; the next pointermove
          // restarts it.
          const before = element.scrollTop
          element.scrollTop = before + delta
          const applied = element.scrollTop - before
          if (applied === 0) return
          // keep the tracked scrollTop in step so pointerMinutes stays a pure
          // number read (no DOM scrollTop, no forced reflow)
          measured.scrollTop += applied
          applyProposal(measured, e)
          rafScroll = requestAnimationFrame(tick)
        }
        rafScroll = requestAnimationFrame(tick)
      }
    }

    // idempotent: pointerup, pointercancel, Escape, blur and the calendar-level
    // teardown can race, and every step here is safe to repeat
    const cleanup = () => {
      activeGestureCancels.delete(cancel)
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerup", onPointerUp)
      window.removeEventListener("pointercancel", onCancel)
      window.removeEventListener("blur", onWindowBlur)
      window.removeEventListener("keydown", onKeyDown, true)
      if (rafScroll) cancelAnimationFrame(rafScroll)
      if (touchTimer) clearTimeout(touchTimer)
      hintEl?.remove()
      hintEl = null
      carryEl?.remove()
      carryEl = null
      setBodyDragging(false)
    }

    const cancel = () => {
      cleanup()
      if (surface) {
        lastGestureEndedAt = performance.now()
        internals.setDrag(null)
        internals.setSlotDraft(null)
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation()
        cancel()
      }
    }

    // focus loss mid-gesture (alt-tab, OS dialogs) means the release may never
    // be delivered; treat it as a cancel so the gesture cannot get stuck and
    // commit its stale proposal on the next click
    const onWindowBlur = () => cancel()

    const onPointerMove = (e: PointerEvent) => {
      // a second finger must not drive - or cancel the pending long press of -
      // the gesture this pointer started
      if (e.pointerId !== pointerId) return
      lastPointer = e
      let measured = surface
      if (!measured) {
        const distance = Math.hypot(e.clientX - startX, e.clientY - startY)
        if (isTouch) {
          // Long-press pending: moving past tolerance means scroll, not drag
          if (distance > activation.touchTolerancePx) cancel()
          return
        }
        if (distance < activationDistance) return
        measured = activate()
      }
      applyProposal(measured, e)
      autoScroll(measured, e)
      updateHint(e)
      positionCarry(e)
    }

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      cleanup()
      if (!surface) return
      lastGestureEndedAt = performance.now()

      const state = instance.getState()
      if (config.kind === "create") {
        const draft = state.slotDraft
        internals.setSlotDraft(null)
        if (draft) {
          api.select({
            slot: { start: draft.start, end: draft.end, allDay: draft.allDay },
          })
          settings.onSelectSlot?.(draft)
        }
        return
      }
      const drag = state.drag
      internals.setDrag(null)
      if (!drag) return
      const { occurrence } = config.segment
      const unchanged =
        drag.proposedStart.getTime() === occurrence.start.getTime() &&
        drag.proposedEnd.getTime() === occurrence.end.getTime() &&
        (drag.proposedResourceId === undefined ||
          drag.proposedResourceId === occurrence.event.resourceId)
      if (unchanged) return
      // Commit through the one validation funnel; consumer reject = automatic
      // revert because the calendar never mutated during the gesture.
      const committed = internals.applyProposedUpdate({
        event: occurrence.event,
        occurrence,
        start: drag.proposedStart,
        end: drag.proposedEnd,
        allDay: drag.proposedAllDay,
        resourceId: drag.proposedResourceId,
        source: config.kind === "move" ? "drag" : config.kind,
      })
      // the polite live region is the only feedback a screen-reader user gets
      // that the drop landed, and on what: the stored dates, which onEventUpdate
      // may have adjusted; a vetoed commit stays silent
      if (committed && announcer) {
        announcer.textContent = `${occurrence.event.title}, ${settings.i18n.functions.formatEventTime(
          toZoned(committed.start, timeZone),
          toZoned(committed.end, timeZone),
          committed.allDay,
          { locale: settings.locale }
        )}`
      }
    }

    const onCancel = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      cancel()
    }

    window.addEventListener("pointermove", onPointerMove)
    window.addEventListener("pointerup", onPointerUp)
    window.addEventListener("pointercancel", onCancel)
    // a resize on a precise pointer is live from the first frame, so it never
    // reaches activate() to arm its own blur cancel
    if (surface) window.addEventListener("blur", onWindowBlur)
    window.addEventListener("keydown", onKeyDown, true)
    activeGestureCancels.add(cancel)

    // Touch: long-press activation (movement past tolerance cancels above)
    if (isTouch) {
      touchTimer = setTimeout(() => {
        applyProposal(activate(), lastPointer)
      }, activation.touchDelayMs)
    }
  }

  /** Per-chip / per-surface pointer gesture wiring. */
  function useEventCalendarGestures(): EventCalendarGestures<TData> {
    const instance = useEventCalendar()
    // Overlay classNames bridged from React config into the vanilla-DOM engine
    // (which must never import from the chip module - circular).
    const { classNames } = useEventCalendarViewConfig()
    const ui = useMemo(
      () => ({
        dragCarry: classNames?.dragCarry,
        dragCarryInvalid: classNames?.dragCarryInvalid,
        dropHint: classNames?.dropHint,
      }),
      [classNames]
    )

    // An in-flight gesture lives on window listeners and body-appended overlays,
    // so it must never outlive the calendar. Chips hold this hook too and they
    // legitimately unmount mid-gesture, so only the LAST consumer leaving - the
    // calendar itself going away - aborts.
    useEffect(() => {
      gestureConsumers += 1
      return () => {
        gestureConsumers -= 1
        if (gestureConsumers === 0) cancelActiveEventCalendarGestures()
      }
    }, [])

    const canDrag = useCallback(
      (segment: EventCalendarSegment<TData>) => {
        const { interactions } = instance.getState()
        const event = segment.occurrence.event
        return interactions.drag && !event.readOnly && event.draggable !== false
      },
      [instance]
    )

    const canResize = useCallback(
      (segment: EventCalendarSegment<TData>) => {
        const { interactions } = instance.getState()
        const event = segment.occurrence.event
        return (
          interactions.resize && !event.readOnly && event.resizable !== false
        )
      },
      [instance]
    )

    const beginMove = useCallback(
      (e: React.PointerEvent, segment: EventCalendarSegment<TData>) => {
        if (e.button !== 0) return
        if (!canDrag(segment)) {
          // refused, but still give feedback + broadcast on a real drag attempt
          beginBlockedGesture(instance, e.nativeEvent, segment, "move")
          return
        }
        const origin = e.currentTarget
        if (!(origin instanceof HTMLElement)) return
        beginGesture({
          instance,
          kind: "move",
          origin,
          startEvent: e.nativeEvent,
          segment,
          ui,
        })
      },
      [instance, canDrag, ui]
    )

    const beginResize = useCallback(
      (
        e: React.PointerEvent,
        segment: EventCalendarSegment<TData>,
        edge: "start" | "end"
      ) => {
        if (e.button !== 0) return
        if (!canResize(segment)) {
          e.stopPropagation()
          beginBlockedGesture(instance, e.nativeEvent, segment, "resize")
          return
        }
        e.stopPropagation()
        e.preventDefault()
        const origin = e.currentTarget
        if (!(origin instanceof HTMLElement)) return
        beginGesture({
          instance,
          kind: edge === "start" ? "resize-start" : "resize-end",
          origin,
          startEvent: e.nativeEvent,
          segment,
          ui,
        })
      },
      [instance, canResize, ui]
    )

    const beginCreate = useCallback(
      (e: React.PointerEvent, day: Date, allDay: boolean) => {
        if (e.button !== 0) return
        if (!instance.getState().interactions.selectSlot) return
        const origin = e.currentTarget
        if (!(origin instanceof HTMLElement)) return
        beginGesture({
          instance,
          kind: "create",
          origin,
          startEvent: e.nativeEvent,
          createDay: day,
          createAllDay: allDay,
          ui,
        })
      },
      [instance, ui]
    )

    return { beginMove, beginResize, beginCreate, canDrag, canResize }
  }

  return { useEventCalendarGestures }
}

const defaultEventCalendarGestures = createEventCalendarGestures(
  defaultEventCalendarCore
)
const { useEventCalendarGestures } = defaultEventCalendarGestures

export type { EventCalendarGestureParts, EventCalendarGestures }
export {
  createEventCalendarGestures,
  defaultEventCalendarGestures,
  EVENT_CALENDAR_ACTIVATION,
  cancelActiveEventCalendarGestures,
  markChipPress,
  useEventCalendarGestures,
  wasRecentChipPress,
  wasRecentDrag,
}
