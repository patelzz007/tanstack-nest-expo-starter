import { Field, FieldLabel } from "@repo/ui/components/field";
import { Textarea } from "@repo/ui/components/textarea";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Field className="w-full">
        <FieldLabel htmlFor="textarea-with-label">Your Message</FieldLabel>
        <Textarea id="textarea-with-label" placeholder="Type your message here…" rows={6} />
      </Field>
    </div>
  );
}
