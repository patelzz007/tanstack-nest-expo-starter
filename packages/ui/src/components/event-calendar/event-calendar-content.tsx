"use client"

import { type ComponentType, type ReactElement, type ReactNode } from "react"
import {
  defaultEventCalendarCore,
  type EventCalendarCore,
} from "@repo/ui/components/event-calendar/event-calendar"
import {
  defaultEventCalendarAgendaParts,
  type EventCalendarAgendaParts,
} from "@repo/ui/components/event-calendar/event-calendar-agenda-view"
import {
  defaultEventCalendarMonthParts,
  type EventCalendarMonthParts,
} from "@repo/ui/components/event-calendar/event-calendar-month-view"
import {
  defaultEventCalendarResourceParts,
  type EventCalendarResourceParts,
} from "@repo/ui/components/event-calendar/event-calendar-resource-view"
import {
  defaultEventCalendarTimeGridParts,
  type EventCalendarTimeGridParts,
} from "@repo/ui/components/event-calendar/event-calendar-time-grid"
import type { CalendarView } from "@repo/ui/components/event-calendar/event-calendar-types"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"

import { cn } from "cn"

interface EventCalendarContentProps extends Omit<
  useRender.ComponentProps<"div">,
  "children"
> {
  /** Swap individual view implementations. */
  components?: Partial<Record<CalendarView, ComponentType>>
  /** Replaces the switchboard entirely; read useEventCalendarView() inside. */
  children?: ReactNode
}

/** The view components of one calendar. */
type EventCalendarViewParts<TData extends object> =
  EventCalendarMonthParts<TData> &
    EventCalendarTimeGridParts &
    EventCalendarAgendaParts &
    EventCalendarResourceParts

interface EventCalendarContentParts {
  DEFAULT_VIEW_COMPONENTS: Record<CalendarView, ComponentType>
  EventCalendarContent: (props: EventCalendarContentProps) => ReactElement
}

/** Builds the view switchboard for one calendar. */
function createEventCalendarContent<TData extends object>(
  kit: EventCalendarCore<TData>,
  views: EventCalendarViewParts<TData>
): EventCalendarContentParts {
  const { useEventCalendarSelector, useEventCalendarViewConfig } = kit

  const DEFAULT_VIEW_COMPONENTS: Record<CalendarView, ComponentType> = {
    month: views.EventCalendarMonthView,
    week: views.EventCalendarWeekView,
    day: views.EventCalendarDayView,
    days: views.EventCalendarDaysView,
    agenda: views.EventCalendarAgendaView,
    resource: views.EventCalendarResourceView,
  }

  function EventCalendarContent({
    className,
    render,
    components,
    children,
    ...props
  }: EventCalendarContentProps): ReactElement {
    const viewConfig = useEventCalendarViewConfig()
    const view = useEventCalendarSelector((state) => state.view)
    const loading = useEventCalendarSelector((state) => state.loading)
    const datePending = useEventCalendarSelector((state) => state.datePending)

    const resolved = {
      ...DEFAULT_VIEW_COMPONENTS,
      ...viewConfig.components,
      ...components,
    }
    // A spread copies keys that hold `undefined`, so `components={{ month: isPro
    // ? ProMonth : undefined }}` would erase the default and render <undefined />.
    const ActiveView = resolved[view] ?? DEFAULT_VIEW_COMPONENTS[view]

    const defaultProps = {
      "data-slot": "event-calendar-content",
      "data-view": view,
      "data-loading": loading || undefined,
      className: cn(
        "relative flex min-h-0 min-w-0 flex-1 flex-col",
        "data-loading:pointer-events-none data-loading:opacity-60",
        viewConfig.classNames?.content,
        className
      ),
      // While the date is pending (datePending), no view renders.
      children: datePending ? null : (children ?? <ActiveView />),
    }

    return useRender({
      defaultTagName: "div",
      render,
      props: mergeProps<"div">(defaultProps, props),
    })
  }

  return { DEFAULT_VIEW_COMPONENTS, EventCalendarContent }
}

/** Bound to the calendar for loosely typed data. */
const defaultEventCalendarContentParts = createEventCalendarContent(
  defaultEventCalendarCore,
  {
    ...defaultEventCalendarMonthParts,
    ...defaultEventCalendarTimeGridParts,
    ...defaultEventCalendarAgendaParts,
    ...defaultEventCalendarResourceParts,
  }
)
const { DEFAULT_VIEW_COMPONENTS, EventCalendarContent } =
  defaultEventCalendarContentParts

export {
  createEventCalendarContent,
  DEFAULT_VIEW_COMPONENTS,
  EventCalendarContent,
}
export type { EventCalendarContentParts, EventCalendarContentProps }
