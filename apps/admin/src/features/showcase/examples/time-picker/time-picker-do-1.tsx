import { Field, FieldLabel } from "@repo/ui/components/field";
import { TimePicker } from "@repo/ui/components/time-picker";
import * as React from "react";

export function TimePickerDo1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel id="time-picker-do-1-label" htmlFor="time-picker-do-1">
        Slot
      </FieldLabel>
      <TimePicker id="time-picker-do-1" minuteStep={30} defaultValue="10:30" aria-labelledby="time-picker-do-1-label" />
    </Field>
  );
}
