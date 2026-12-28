import { Field, FieldDescription } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import * as React from "react";

export function LabelDo1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <Label htmlFor="label-do-1-email">Work email</Label>
      <Input id="label-do-1-email" type="email" aria-describedby="label-do-1-hint" />
      <FieldDescription id="label-do-1-hint">We send the invoice here.</FieldDescription>
    </Field>
  );
}
