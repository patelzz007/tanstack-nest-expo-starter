import { Field, FieldLabel } from "@repo/ui/components/field";
import { PasswordInput } from "@repo/ui/components/password-input";
import * as React from "react";

export function PasswordInputDont2Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="password-input-dont-2">Password</FieldLabel>
      <PasswordInput id="password-input-dont-2" defaultValue="hunter2-saved" defaultVisible />
    </Field>
  );
}
