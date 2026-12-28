import { Field, FieldLabel } from "@repo/ui/components/field";
import { Textarea } from "@repo/ui/components/textarea";
import * as React from "react";

export function TextareaDo1Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="textarea-do-1-feedback">What could we do better?</FieldLabel>
      <Textarea id="textarea-do-1-feedback" rows={4} />
    </Field>
  );
}
