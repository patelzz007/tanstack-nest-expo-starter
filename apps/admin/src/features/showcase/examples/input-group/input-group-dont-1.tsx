import { Field, FieldLabel } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@repo/ui/components/input-group";
import * as React from "react";

export function InputGroupDont1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="input-group-dont-1-price">Price</FieldLabel>
      <InputGroup>
        <InputGroupAddon>
          <InputGroupText>Amount in US dollars, before tax</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput id="input-group-dont-1-price" inputMode="decimal" defaultValue="24.00" />
      </InputGroup>
    </Field>
  );
}
