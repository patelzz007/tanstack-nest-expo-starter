"use client";

import { Calendar } from "@repo/ui/components/calendar";
import { Card, CardContent } from "@repo/ui/components/card";
import { useToday } from "@repo/ui/hooks/use-today";
import { addDays } from "date-fns";
import { Suspense, useState, type JSX } from "react";
import type { DateRange } from "react-day-picker";

// It reads the clock while rendering: under Suspense, a prerendered page
// (Next.js Cache Components) leaves it out of the static shell.
export function Pattern(): JSX.Element {
  return (
    <Suspense>
      <CalendarDemo />
    </Suspense>
  );
}

function CalendarDemo() {
  const today = useToday();
  const [date, setDate] = useState<DateRange | undefined>({
    from: today,
    to: addDays(today, 5),
  });

  return (
    <Card className="p-0">
      <CardContent className="p-0">
        <Calendar
          classNames={{
            day: "relative before:absolute before:inset-y-px before:inset-x-0 [&.range-start:not(.range-end):before]:bg-linear-to-r before:from-transparent before:from-50% before:to-accent before:to-50% [&.range-end:not(.range-start):before]:bg-linear-to-l",
            day_button:
              "!rounded-full group-[.range-start:not(.range-end)]:rounded-e-full group-[.range-end:not(.range-start)]:rounded-s-full",
          }}
          mode="range"
          onSelect={setDate}
          selected={date}
        />
      </CardContent>
    </Card>
  );
}
