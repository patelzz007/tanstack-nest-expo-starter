import * as React from "react";

import { GuidelineCalendar } from "@/features/showcase/examples/event-calendar/event-calendar-guideline-sample";

export function EventCalendarDont2Example(): React.JSX.Element {
  return <GuidelineCalendar initialView="week" legend={false} />;
}
