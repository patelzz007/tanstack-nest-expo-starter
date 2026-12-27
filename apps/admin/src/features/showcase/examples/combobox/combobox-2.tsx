import { Combobox, ComboboxInput } from "@repo/ui/components/combobox";
import { Field } from "@repo/ui/components/field";
import type * as React from "react";

export function Combobox2Example(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <Combobox>
        <ComboboxInput placeholder="Select a framework" disabled />
      </Combobox>
    </Field>
  );
}
