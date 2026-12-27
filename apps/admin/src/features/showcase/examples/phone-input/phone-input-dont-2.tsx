import { Field, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

export function PhoneInputDont2Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="phone-input-dont-2">Mobile number</FieldLabel>
      <Input id="phone-input-dont-2" type="text" defaultValue="012-345 6789" />
    </Field>
  );
}
