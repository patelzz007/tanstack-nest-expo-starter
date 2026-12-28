import { DatePicker } from "@repo/ui/components/date-picker";
import { Field, FieldLabel } from "@repo/ui/components/field";
import type * as React from "react";
import { useState } from "react";

export function Input11Example(): React.JSX.Element {
  const [date, setDate] = useState<string>("");

  return (
    <Field className="max-w-xs">
      <FieldLabel htmlFor="input-demo-date">Date</FieldLabel>
      <DatePicker id="input-demo-date" value={date} onValueChange={setDate} placeholder="Pick a date" />
      <output className="block overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre">
        {JSON.stringify({ date: date === "" ? null : date }, null, 2)}
      </output>
    </Field>
  );
}
