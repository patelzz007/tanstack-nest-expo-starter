import * as React from "react";

import { GuidelineCalendar } from "@/features/showcase/examples/event-calendar/event-calendar-guideline-sample";

export function EventCalendarDo1Example(): React.JSX.Element {
  return <GuidelineCalendar initialView="week" legend />;
}
