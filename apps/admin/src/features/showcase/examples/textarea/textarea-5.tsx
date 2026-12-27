import { Field, FieldLabel } from "@repo/ui/components/field";
import { Textarea } from "@repo/ui/components/textarea";
import * as React from "react";

export function Textarea5Example(): React.JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Field className="w-full">
        <FieldLabel htmlFor="textarea-disabled">Message (Disabled)</FieldLabel>
        <Textarea id="textarea-disabled" placeholder="Type your message here…" disabled />
      </Field>
    </div>
  );
}
