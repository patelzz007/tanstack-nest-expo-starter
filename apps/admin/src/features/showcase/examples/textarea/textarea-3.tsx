import { Field, FieldLabel } from "@repo/ui/components/field";
import { Textarea } from "@repo/ui/components/textarea";
import * as React from "react";

export function Textarea3Example(): React.JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Field className="w-full">
        <FieldLabel htmlFor="textarea-with-label">Your Message</FieldLabel>
        <Textarea id="textarea-with-label" placeholder="Type your message here…" rows={6} />
      </Field>
    </div>
  );
}
