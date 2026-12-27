import { Field, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

export function FieldDo1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="field-do-1-email">Email</FieldLabel>
      <Input id="field-do-1-email" type="email" defaultValue="ada@example.com" />
    </Field>
  );
}
