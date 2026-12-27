import { Field, FieldLabel } from "@repo/ui/components/field";
import { Textarea } from "@repo/ui/components/textarea";
import * as React from "react";

export function TextareaDont1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="textarea-dont-1-city">City</FieldLabel>
      <Textarea id="textarea-dont-1-city" rows={4} />
    </Field>
  );
}
