import { Field, FieldLabel } from "@repo/ui/components/field";
import { PhoneInput } from "@repo/ui/components/phone-input";
import * as React from "react";

export function PhoneInputDo1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="phone-input-do-1">Mobile number</FieldLabel>
      <PhoneInput id="phone-input-do-1" defaultCountry="MY" />
    </Field>
  );
}
