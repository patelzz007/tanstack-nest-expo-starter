import { Field, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

export function PasswordInputDont1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="password-input-dont-1">Password</FieldLabel>
      <Input id="password-input-dont-1" type="password" autoComplete="current-password" />
    </Field>
  );
}
