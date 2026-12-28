import { DatePicker } from "@repo/ui/components/date-picker";
import { Field, FieldError, FieldLabel } from "@repo/ui/components/field";
import * as React from "react";

export function DatePickerDo2Example(): React.JSX.Element {
  const [date, setDate] = React.useState<string>("");
  return (
    <Field data-invalid className="w-full max-w-xs">
      <FieldLabel htmlFor="date-picker-do-2">Delivery date</FieldLabel>
      <DatePicker
        id="date-picker-do-2"
        value={date}
        onValueChange={setDate}
        placeholder="Pick a date"
        aria-invalid
        aria-describedby="date-picker-do-2-error"
      />
      <FieldError id="date-picker-do-2-error">Pick a weekday from tomorrow onwards.</FieldError>
    </Field>
  );
}
