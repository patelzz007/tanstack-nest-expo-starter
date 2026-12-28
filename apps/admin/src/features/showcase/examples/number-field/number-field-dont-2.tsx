import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldScrubArea,
} from "@repo/ui/components/number-field";
import * as React from "react";

export function NumberFieldDont2Example(): React.JSX.Element {
  return (
    <div className="w-full max-w-48">
      <NumberField defaultValue={30} min={0} max={240}>
        <NumberFieldScrubArea label="Duration (minutes)" />
        <NumberFieldGroup>
          <NumberFieldDecrement />
          <NumberFieldInput />
          <NumberFieldIncrement />
        </NumberFieldGroup>
      </NumberField>
    </div>
  );
}
