import { Button } from "@repo/ui/components/button";
import { Calendar } from "@repo/ui/components/calendar";
import { Field, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/popover";
import { Separator } from "@repo/ui/components/separator";
import { TimePicker, TimePickerContent, TimePickerInput } from "@repo/ui/components/time-picker";
import { formatDateInputString } from "@repo/ui/lib/form/date-input";
import { cn } from "@repo/ui/lib/utils";
import { format, setDate, startOfToday } from "date-fns";
import { CalendarIcon } from "lucide-react";
import type * as React from "react";
import { useCallback, useId, useState } from "react";

/** The sample selection: the 12th of this month, 10:30 to 12:30. */
const SAMPLE_DAY = 12;
const DEFAULT_START_TIME = "10:30";
const DEFAULT_END_TIME = "12:30";

const TRIGGER_BUTTON = <Button className="group/pick-date w-60 justify-between" variant="outline" />;

function initialSelection(): Date {
  return setDate(startOfToday(), SAMPLE_DAY);
}

interface TimeFieldProps {
  readonly label: string;
  readonly value: string | null;
  /** The earliest time that can be picked, as `HH:mm`. */
  readonly min?: string | undefined;
  readonly onValueChange: (value: string | null) => void;
}

function TimeField({ label, value, min, onValueChange }: TimeFieldProps): React.JSX.Element {
  const id = useId();
  const labelId = `${id}-label`;

  return (
    <Field className="gap-1.5">
      <FieldLabel id={labelId} htmlFor={id}>
        {label}
      </FieldLabel>
      <TimePicker id={id} aria-labelledby={labelId} value={value} min={min} onValueChange={onValueChange}>
        <TimePickerInput />
        <TimePickerContent />
      </TimePicker>
    </Field>
  );
}

export function Calendar30Example(): React.JSX.Element {
  const [date, setSelectedDate] = useState<Date | undefined>(initialSelection);
  const [startTime, setStartTime] = useState<string | null>(DEFAULT_START_TIME);
  const [endTime, setEndTime] = useState<string | null>(DEFAULT_END_TIME);

  // A start moved past the end takes the end with it, so the range never runs backwards.
  const changeStartTime = useCallback((next: string | null): void => {
    setStartTime(next);
    setEndTime((end: string | null): string | null => (next !== null && end !== null && end < next ? next : end));
  }, []);

  return (
    <div className="flex w-60 flex-col gap-2">
      <Popover>
        <PopoverTrigger render={TRIGGER_BUTTON}>
          <span className={cn("truncate", date === undefined && "text-muted-foreground")}>
            {date === undefined ? "Pick a date and time" : format(date, "PPP")}
          </span>
          <CalendarIcon
            aria-hidden="true"
            className="shrink-0 text-muted-foreground/80 transition-colors group-hover:text-foreground"
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto">
          <Calendar className="p-0" mode="single" onSelect={setSelectedDate} selected={date} />

          <Separator />

          <FieldGroup className="grid grid-cols-2 gap-2.5">
            <TimeField label="Start Time" value={startTime} onValueChange={changeStartTime} />
            <TimeField label="End Time" value={endTime} min={startTime ?? undefined} onValueChange={setEndTime} />
          </FieldGroup>
        </PopoverContent>
      </Popover>
      <output className="block overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre">
        {JSON.stringify({ date: date === undefined ? null : formatDateInputString(date), startTime, endTime }, null, 2)}
      </output>
    </div>
  );
}
