import { Field, FieldDescription, FieldLabel } from "@repo/ui/components/field";
import { TimePicker, TimePickerContent, TimePickerInput } from "@repo/ui/components/time-picker";
import type * as React from "react";
import { useState } from "react";

export function Input14Example(): React.JSX.Element {
  const [time, setTime] = useState<string | null>(null);

  return (
    <Field className="max-w-xs">
      <FieldLabel id="input-demo-time-label" htmlFor="input-demo-time">
        Time
      </FieldLabel>
      <TimePicker
        value={time}
        onValueChange={setTime}
        id="input-demo-time"
        aria-labelledby="input-demo-time-label"
        aria-describedby="input-demo-time-description"
      >
        <TimePickerInput />
        <TimePickerContent />
      </TimePicker>
      <FieldDescription id="input-demo-time-description">
        24-hour time. Type it, or pick it with the clock button.
      </FieldDescription>
      <output className="block overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre">
        {JSON.stringify({ time }, null, 2)}
      </output>
    </Field>
  );
}
