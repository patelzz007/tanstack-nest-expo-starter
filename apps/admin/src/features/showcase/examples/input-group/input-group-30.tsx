import { Field } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@repo/ui/components/input-group";
import * as React from "react";

export function InputGroup30Example(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupAddon className="pr-2">
          <InputGroupText>€</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput placeholder="0.00" className="border-x border-border" />
        <InputGroupAddon align="inline-end" className="pl-2">
          <InputGroupText>EUR</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
