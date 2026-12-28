import { Field } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import * as React from "react";

export function LabelDont1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <Label htmlFor="label-dont-1-email">Enter the work email address we should send every invoice to</Label>
      <Input id="label-dont-1-email" type="email" />
    </Field>
  );
}
