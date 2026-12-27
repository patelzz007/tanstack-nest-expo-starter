import { Checkbox } from "@repo/ui/components/checkbox";
import { Field, FieldLabel } from "@repo/ui/components/field";
import * as React from "react";

export function CheckboxDo1Example(): React.JSX.Element {
  return (
    <div className="w-fit">
      <Field orientation="horizontal">
        <Checkbox id="checkbox-do-1" />
        <FieldLabel htmlFor="checkbox-do-1">Email me product updates</FieldLabel>
      </Field>
    </div>
  );
}
