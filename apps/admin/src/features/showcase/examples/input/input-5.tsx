import { Field, FieldError, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

export function Input5Example(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <FieldLabel htmlFor="input-demo-error">Email</FieldLabel>
      <Input id="input-demo-error" type="email" placeholder="name@example.com" aria-invalid="true" />
      <FieldError>Please enter a valid email address.</FieldError>
    </Field>
  );
}
