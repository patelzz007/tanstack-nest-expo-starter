import { Field, FieldLabel } from "@repo/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/native-select";
import * as React from "react";

export function NativeSelectDo2Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="native-select-do-2">Department</FieldLabel>
      <NativeSelect id="native-select-do-2" defaultValue="">
        <NativeSelectOption value="" disabled>
          Choose a department
        </NativeSelectOption>
        <NativeSelectOption value="sales">Sales</NativeSelectOption>
        <NativeSelectOption value="support">Support</NativeSelectOption>
      </NativeSelect>
    </Field>
  );
}
