import { Field, FieldLabel } from "@repo/ui/components/field";
import { MultiDatePicker } from "@repo/ui/components/multi-date-picker";
import * as React from "react";

/** Nothing picked yet. */
const NO_DAYS: readonly string[] = [];

export function MultiDatePickerDont1Example(): React.JSX.Element {
  const [days, setDays] = React.useState<readonly string[]>(NO_DAYS);
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="multi-date-picker-dont-1">Interview days</FieldLabel>
      <MultiDatePicker id="multi-date-picker-dont-1" value={days} onValueChange={setDays} maxDates={3} placeholder="Pick days" />
    </Field>
  );
}
