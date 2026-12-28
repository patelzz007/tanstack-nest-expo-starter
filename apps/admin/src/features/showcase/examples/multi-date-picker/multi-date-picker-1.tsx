import { Label } from "@repo/ui/components/label";
import { MultiDatePicker } from "@repo/ui/components/multi-date-picker";
import { formatDateInputString } from "@repo/ui/lib/form/date-input";
import { addMonths } from "date-fns";
import * as React from "react";

import { useSampleNow } from "@/features/showcase/examples/sample-clock";

/** How far ahead days can be picked. */
const BOOKING_WINDOW_MONTHS = 3;
/** The most days one pick accepts. */
const MAX_PICKED_DAYS = 5;
const NO_DAYS: readonly string[] = [];

export function MultiDatePicker1Example(): React.JSX.Element {
  const [days, setDays] = React.useState<readonly string[]>(NO_DAYS);
  // One stable "now": the bounds only need to be right for this visit.
  const today = new Date(useSampleNow());

  return (
    <div className="flex w-full max-w-sm flex-col gap-1.5">
      <Label htmlFor="usage-multi-date-picker">Available days</Label>
      <MultiDatePicker
        id="usage-multi-date-picker"
        value={days}
        onValueChange={setDays}
        placeholder="Pick up to 5 days"
        fromDate={formatDateInputString(today)}
        toDate={formatDateInputString(addMonths(today, BOOKING_WINDOW_MONTHS))}
        maxDates={MAX_PICKED_DAYS}
      />
      <output className="block overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre">
        {JSON.stringify({ availableDays: days }, null, 2)}
      </output>
    </div>
  );
}
