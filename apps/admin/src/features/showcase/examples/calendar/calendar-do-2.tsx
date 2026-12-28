import { Calendar } from "@repo/ui/components/calendar";
import * as React from "react";

import { useSampleNow } from "@/features/showcase/examples/sample-clock";

export function CalendarDo2Example(): React.JSX.Element {
  const today = new Date(useSampleNow());
  const [date, setDate] = React.useState<Date | undefined>();
  return <Calendar mode="single" selected={date} onSelect={setDate} disabled={{ before: today }} />;
}
