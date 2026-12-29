import { Field, FieldDescription, FieldLabel } from "@repo/ui/components/field";
import { TimePicker, TimePickerContent, TimePickerInput } from "@repo/ui/components/time-picker";
import type * as React from "react";
import { useState } from "react";

export function Input33Example(): React.JSX.Element {
  const [time, setTime] = useState<string | null>(null);

  return (
    <Field className="max-w-xs">
      <FieldLabel id="input-demo-seconds-label" htmlFor="input-demo-seconds">
        Time with seconds
      </FieldLabel>
      {/* Seconds are off unless `granularity` asks for them. */}
      <TimePicker
        value={time}
        onValueChange={setTime}
        id="input-demo-seconds"
        aria-labelledby="input-demo-seconds-label"
        aria-describedby="input-demo-seconds-description"
        granularity="second"
      >
        <TimePickerInput />
        <TimePickerContent />
      </TimePicker>
      <FieldDescription id="input-demo-seconds-description">Hours, minutes and seconds.</FieldDescription>
      <output className="block overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre">
        {JSON.stringify({ time }, null, 2)}
      </output>
    </Field>
  );
}
