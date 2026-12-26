import { Calendar, CalendarDayButton } from "@repo/ui/components/calendar";
import { Suspense, useState, type ComponentProps, type JSX } from "react";

function getPriceForDate(date: Date) {
  const seed = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

  const val = (seed * 9301 + 49297) % 233280;

  return Math.floor(50 + (val / 233280) * 200);
}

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
  const [date, setDate] = useState<Date | undefined>(() => new Date());

  return (
    <Calendar
      mode="single"
      selected={date}
      onSelect={setDate}
      showOutsideDays={false}
      className="rounded-lg border [--cell-size:--spacing(12)]"
      components={{ DayButton: PriceDayButton }}
    />
  );
}

function PriceDayButton({ children, modifiers, day, ...props }: ComponentProps<typeof CalendarDayButton>): JSX.Element {
  const price = getPriceForDate(day.date);
  const isGreen = price < 100;

  return (
    <CalendarDayButton day={day} modifiers={modifiers} {...props}>
      {children}
      {!modifiers.outside && <span className={isGreen ? "text-green-600 dark:text-green-400" : ""}>${price}</span>}
    </CalendarDayButton>
  );
}
