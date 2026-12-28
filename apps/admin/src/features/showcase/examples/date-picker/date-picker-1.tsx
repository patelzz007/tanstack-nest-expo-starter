import { DatePicker } from "@repo/ui/components/date-picker";
import { Label } from "@repo/ui/components/label";
import { formatDateInputString } from "@repo/ui/lib/form/date-input";
import { addMonths } from "date-fns";
import * as React from "react";

import { useSampleNow } from "@/features/showcase/examples/sample-clock";

/** How far ahead a delivery can be booked. */
const BOOKING_WINDOW_MONTHS = 3;

export function DatePicker1Example(): React.JSX.Element {
  const [date, setDate] = React.useState<string>("");
  // One stable "now": the bounds only need to be right for this visit.
  const today = new Date(useSampleNow());

  return (
    <div className="flex w-full max-w-xs flex-col gap-1.5">
      <Label htmlFor="usage-date-picker">Delivery date</Label>
      <DatePicker
        id="usage-date-picker"
        value={date}
        onValueChange={setDate}
        placeholder="Pick a date"
        fromDate={formatDateInputString(today)}
        toDate={formatDateInputString(addMonths(today, BOOKING_WINDOW_MONTHS))}
      />
      <output className="block overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre">
        {JSON.stringify({ deliveryDate: date === "" ? null : date }, null, 2)}
      </output>
    </div>
  );
}
