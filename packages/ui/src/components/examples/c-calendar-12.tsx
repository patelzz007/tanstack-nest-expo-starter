"use client";

import { Button } from "@repo/ui/components/button";
import { Calendar } from "@repo/ui/components/calendar";
import { Card, CardContent } from "@repo/ui/components/card";
import { useToday } from "@repo/ui/hooks/use-today";
import { addDays } from "date-fns";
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
  const selectedDay = addDays(today, -28);
  const [month, setMonth] = useState(selectedDay);
  const [date, setDate] = useState<Date | undefined>(selectedDay);

  return (
    <Card className="p-0">
      <CardContent className="p-0">
        <Calendar mode="single" month={month} onMonthChange={setMonth} onSelect={setDate} selected={date} />
        <Button
          className="mb-2 ml-4"
          onClick={() => {
            setDate(today);
            setMonth(today);
          }}
          size="sm"
          variant="outline"
        >
          Current today
        </Button>
      </CardContent>
    </Card>
  );
}
