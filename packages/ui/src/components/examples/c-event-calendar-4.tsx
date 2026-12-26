"use client"

import { Suspense, useMemo, useRef, type ReactNode } from "react"
import {
  type EventCalendarApi,
  type EventCalendarRenderEventProps,
} from "@repo/ui/components/event-calendar/event-calendar"
import { createEventCalendar } from "@repo/ui/components/event-calendar/create-event-calendar"
import type { CalendarEvent } from "@repo/ui/components/event-calendar/event-calendar-types"
import { addDays, startOfDay, startOfWeek } from "date-fns"

import { Button } from "@repo/ui/components/button"
import { Card, CardContent } from "@repo/ui/components/card"
import {
  PaletteIcon,
  CodeIcon,
  MegaphoneIcon,
  CompassIcon,
  FlagIcon,
  PlusIcon,
} from "lucide-react"

type Category = "design" | "engineering" | "marketing" | "product"

/** One source of truth per track: the bar color, its legend label, and the
 *  leading icon. IconPlaceholder props stay static string literals here (a rule
 *  the `shadcn add` transform relies on) - the map just picks which prebuilt
 *  element to render. */
const CATEGORY: Record<
  Category,
  { label: string; color: string; icon: ReactNode }
> = {
  design: {
    label: "Design",
    color: "var(--color-violet-500)",
    icon: <PaletteIcon className="size-3.5" aria-hidden="true" />,
  },
  engineering: {
    label: "Engineering",
    color: "var(--color-sky-500)",
    icon: <CodeIcon className="size-3.5" aria-hidden="true" />,
  },
  marketing: {
    label: "Marketing",
    color: "var(--color-orange-500)",
    icon: <MegaphoneIcon className="size-3.5" aria-hidden="true" />,
  },
  product: {
    label: "Product",
    color: "var(--color-teal-500)",
    icon: <CompassIcon className="size-3.5" aria-hidden="true" />,
  },
}

interface EventData {
  category: Category
}

const {
  EventCalendar,
  EventCalendarContent,
  EventCalendarNav,
  EventCalendarToolbar,
} = createEventCalendar<EventData>()

/** A month of cross-functional work: multi-day project bars you can drag to
 *  reschedule and resize by the edge to span more or fewer days. Anchored to
 *  the current week so the month opens full. */
function buildEvents(anchor: Date): CalendarEvent<EventData>[] {
  const week = startOfWeek(startOfDay(anchor), { weekStartsOn: 1 })
  const day = (offset: number) => addDays(week, offset)

  const span = (
    id: string,
    title: string,
    startOffset: number,
    endOffset: number,
    category: Category
  ): CalendarEvent<EventData> => ({
    id,
    title,
    // all-day, end-exclusive: [startOffset, endOffset) covers whole days
    start: day(startOffset),
    end: day(endOffset),
    allDay: true,
    color: CATEGORY[category].color,
    data: { category },
  })

  return [
    span("onboarding", "Onboarding revamp", -2, 1, "product"),
    span("design-sprint", "Design sprint", 1, 4, "design"),
    span("api-migration", "API migration", 2, 6, "engineering"),
    span("user-research", "User research", 3, 5, "product"),
    span("brand-refresh", "Brand refresh", 8, 10, "design"),
    span("launch", "Launch campaign", 9, 13, "marketing"),
    span("roadmap", "Roadmap review", 15, 16, "engineering"),
  ]
}

/** Each track under the optional key an event's data would name it by. */
const TRACKS = new Map(
  Object.values(CATEGORY).map(
    (track): [string | undefined, (typeof CATEGORY)[Category]] => [
      track.label.toLowerCase(),
      track,
    ]
  )
)

/** Fully custom chip via `renderEvent`: a compact single-row bar with an inline
 *  category icon (no container) and the title. The icon and title share one
 *  `flex items-center` row so the bar stays slim at any span. */
function renderChip({ occurrence }: EventCalendarRenderEventProps<EventData>): React.JSX.Element {
  const track = TRACKS.get(occurrence.event.data?.category)

  return (
    <span className="flex w-full min-w-0 items-center gap-1.5">
      <span className="flex shrink-0 text-(--ec-event-color)">
        {track?.icon}
      </span>
      <span className="truncate font-medium">{occurrence.event.title}</span>
    </span>
  )
}

/** Hover tooltip: the title and its track. */
function renderTooltip({
  occurrence,
}: {
  occurrence: { event: CalendarEvent<EventData> }
}): React.JSX.Element {
  return (
    <div className="space-y-0.5">
      <p className="font-medium">{occurrence.event.title}</p>
      <p className="text-muted-foreground text-xs">
        {TRACKS.get(occurrence.event.data?.category)?.label}
      </p>
    </div>
  )
}

// It reads the clock while rendering: under Suspense, a prerendered page
// (Next.js Cache Components) leaves it out of the static shell.
export function Pattern(): React.JSX.Element {
  return (
    <Suspense>
      <EventCalendarDemo />
    </Suspense>
  )
}

function EventCalendarDemo(): React.JSX.Element {
  const events = useMemo(() => buildEvents(new Date()), [])
  const apiRef = useRef<EventCalendarApi<EventData> | null>(null)
  const counter = useRef(0)

  // Add a multi-day design project starting today and jump to it - a minimal
  // stand-in for a real "new project" flow.
  const addProject = () => {
    const start = startOfDay(new Date())
    apiRef.current?.addEvent({
      id: `project-${counter.current++}`,
      title: "New project",
      start,
      end: addDays(start, 3),
      allDay: true,
      color: CATEGORY.design.color,
      data: { category: "design" },
    })
    apiRef.current?.goTo(start)
  }

  // Add a single-day product milestone today.
  const addMilestone = () => {
    const start = startOfDay(new Date())
    apiRef.current?.addEvent({
      id: `milestone-${counter.current++}`,
      title: "Milestone",
      start,
      end: addDays(start, 1),
      allDay: true,
      color: CATEGORY.product.color,
      data: { category: "product" },
    })
    apiRef.current?.goTo(start)
  }

  return (
    <div className="w-full p-4">
      <Card className="w-full py-0">
        <CardContent className="rounded-[inherit] p-0">
          <EventCalendar
            defaultEvents={events}
            defaultView="month"
            weekStartsOn={1}
            apiRef={apiRef}
            renderEvent={renderChip}
            renderEventTooltip={renderTooltip}
            eventTooltip={{ side: "top" }}
            // drag to reschedule a project, resize the edge to change how many
            // days it spans; slot-drag creation stays off (it's a chip showcase)
            interactions={{ drag: true, resize: true, selectSlot: false }}
            className="h-[640px] w-full rounded-[inherit]"
          >
            <div className="flex flex-wrap items-center gap-2 pe-2">
              <EventCalendarNav
                className="min-w-0 flex-1"
                showViewSwitcher={false}
              />
              <EventCalendarToolbar>
                <Button variant="outline" size="sm" onClick={addMilestone}>
                  <FlagIcon className="size-4" aria-hidden="true" />
                  Milestone
                </Button>
                <Button size="sm" onClick={addProject}>
                  <PlusIcon className="size-4" aria-hidden="true" />
                  New project
                </Button>
              </EventCalendarToolbar>
            </div>
            <EventCalendarContent />
          </EventCalendar>
          {/* Track legend - runtime var(--color-*) swatches ride inline styles
              rather than synthesized utility classes. */}
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-4 py-3 text-xs">
            {Object.values(CATEGORY).map((category) => (
              <span key={category.label} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-2 rounded-full"
                  style={{ backgroundColor: category.color }}
                />
                {category.label}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
