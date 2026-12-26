import type { JSX } from "react"
import { Checkbox } from "@repo/ui/components/checkbox"
import { Field, FieldLabel } from "@repo/ui/components/field"

export function Pattern(): JSX.Element {
  return (
    <Field orientation="horizontal" className="w-auto">
      <Checkbox id="indeterminate" indeterminate />
      <FieldLabel htmlFor="indeterminate">Indeterminate state</FieldLabel>
    </Field>
  )
}