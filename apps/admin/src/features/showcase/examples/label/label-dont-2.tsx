import { Field } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import * as React from "react";

export function LabelDont2Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <Label htmlFor="label-dont-2-name">Full name *</Label>
      <Input id="label-dont-2-name" />
    </Field>
  );
}
