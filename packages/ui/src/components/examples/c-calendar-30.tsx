import { Button } from "@repo/ui/components/button";
import { Calendar } from "@repo/ui/components/calendar";
import { Field, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@repo/ui/components/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/popover";
import { Separator } from "@repo/ui/components/separator";
import { cn } from "cn";
import { format } from "date-fns";
import { CalendarIcon, ClockIcon } from "lucide-react";
import { Suspense, useId, useState, type JSX } from "react";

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
  const id = useId();
  const [today] = useState(() => new Date());
  const [date, setDate] = useState<Date | undefined>(new Date(today.getFullYear(), today.getMonth(), 12));

  return (
    <Popover>
      <PopoverTrigger id={id} render={<Button className="group/pick-date w-60 justify-between" variant="outline" />}>
        <span className={cn("truncate", !date && "text-muted-foreground")}>
          {date ? format(date, "PPP") : "Pick a date and time"}
        </span>
        <CalendarIcon
          aria-hidden="true"
          className="shrink-0 text-muted-foreground/80 transition-colors group-hover:text-foreground"
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto">
        <Calendar mode="single" selected={date} onSelect={setDate} className="p-0" />

        <Separator />

        <FieldGroup className="grid grid-cols-2 gap-2.5">
          <Field className="gap-1.5">
            <FieldLabel htmlFor="time-from">Start Time</FieldLabel>
            <InputGroup>
              <InputGroupInput
                id="time-from"
                type="time"
                step="1"
                defaultValue="10:30:00"
                className="appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
              />
              <InputGroupAddon>
                <ClockIcon />
              </InputGroupAddon>
            </InputGroup>
          </Field>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="time-to">End Time</FieldLabel>
            <InputGroup>
              <InputGroupInput
                id="time-to"
                type="time"
                step="1"
                defaultValue="12:30:00"
                className="appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
              />
              <InputGroupAddon>
                <ClockIcon />
              </InputGroupAddon>
            </InputGroup>
          </Field>
        </FieldGroup>
      </PopoverContent>
    </Popover>
  );
}
