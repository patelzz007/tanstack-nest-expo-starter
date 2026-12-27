import { Checkbox } from "@repo/ui/components/checkbox";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@repo/ui/components/field";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <Field orientation="horizontal" className="w-auto max-w-xs">
      <Checkbox id="terms-2" defaultChecked />
      <FieldContent>
        <FieldLabel htmlFor="terms-2">Accept terms and conditions</FieldLabel>
        <FieldDescription>This checkbox is used to accept the terms and conditions.</FieldDescription>
      </FieldContent>
    </Field>
  );
}
