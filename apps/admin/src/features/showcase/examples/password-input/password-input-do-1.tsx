import { Field, FieldLabel } from "@repo/ui/components/field";
import { PasswordInput } from "@repo/ui/components/password-input";
import * as React from "react";

export function PasswordInputDo1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="password-input-do-1">Password</FieldLabel>
      <PasswordInput id="password-input-do-1" autoComplete="current-password" />
    </Field>
  );
}
