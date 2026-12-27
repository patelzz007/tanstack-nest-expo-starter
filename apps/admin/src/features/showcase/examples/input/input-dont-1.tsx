import { Field, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

export function InputDont1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="input-dont-1-email">Email</FieldLabel>
      <Input id="input-dont-1-email" type="text" />
    </Field>
  );
}
