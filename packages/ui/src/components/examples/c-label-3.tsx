import type { JSX } from "react"
import { Field } from "@repo/ui/components/field"
import { Label } from "@repo/ui/components/label"
import { Textarea } from "@repo/ui/components/textarea"

export function Pattern(): JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <Label htmlFor="label-demo-message">Message</Label>
      <Textarea id="label-demo-message" placeholder="Type your message here…" />
    </Field>
  )
}