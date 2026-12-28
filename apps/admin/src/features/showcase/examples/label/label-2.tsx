import { Checkbox } from "@repo/ui/components/checkbox";
import { Field } from "@repo/ui/components/field";
import { Label } from "@repo/ui/components/label";
import * as React from "react";

export function Label2Example(): React.JSX.Element {
  return (
    <Field orientation="horizontal" className="mx-auto w-auto">
      <Checkbox id="label-demo-terms" />
      <Label htmlFor="label-demo-terms">Accept terms and conditions</Label>
    </Field>
  );
}
