import { Field } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import * as React from "react";

export function LabelDo2Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <Label htmlFor="label-do-2-name">
        Full name
        <span aria-hidden="true" className="text-destructive">
          *
        </span>
      </Label>
      <Input id="label-do-2-name" required />
    </Field>
  );
}
