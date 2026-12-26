import type { JSX } from "react"
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@repo/ui/components/field"
import { Textarea } from "@repo/ui/components/textarea"

export function Pattern(): JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Field className="w-full">
        <FieldLabel htmlFor="textarea-with-desc">Feedback</FieldLabel>
        <Textarea
          id="textarea-with-desc"
          placeholder="Type your message here…"
          rows={6}
        />
        <FieldDescription>
          Type your message and press enter to send.
        </FieldDescription>
      </Field>
    </div>
  )
}