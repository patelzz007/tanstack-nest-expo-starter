import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldScrubArea,
} from "@repo/ui/components/number-field";
import * as React from "react";

export function NumberFieldDont1Example(): React.JSX.Element {
  return (
    <div className="w-full max-w-48">
      <NumberField defaultValue={0}>
        <NumberFieldScrubArea label="Guests" />
        <NumberFieldGroup>
          <NumberFieldDecrement />
          <NumberFieldInput />
          <NumberFieldIncrement />
        </NumberFieldGroup>
      </NumberField>
    </div>
  );
}
