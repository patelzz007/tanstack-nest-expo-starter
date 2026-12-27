import { Field, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

export function InputDo1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="input-do-1-email">Email</FieldLabel>
      <Input id="input-do-1-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} />
    </Field>
  );
}
