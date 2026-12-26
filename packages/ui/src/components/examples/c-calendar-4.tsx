"use client";

import { Calendar } from "@repo/ui/components/calendar";
import { Card, CardContent } from "@repo/ui/components/card";
import { useToday } from "@repo/ui/hooks/use-today";
import { addDays, subDays } from "date-fns";
import { Suspense, useState, type JSX } from "react";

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
  const [date, setDate] = useState<Date[] | undefined>([
    subDays(today, 17),
    addDays(today, 2),
    addDays(today, 6),
    addDays(today, 8),
  ]);

  return (
    <Card className="p-0">
      <CardContent className="p-0">
        <Calendar mode="multiple" onSelect={setDate} selected={date} />
      </CardContent>
    </Card>
  );
}
