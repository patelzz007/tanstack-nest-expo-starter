import type { JSX } from "react"
import { Field, FieldError } from "@repo/ui/components/field"
import { Input } from "@repo/ui/components/input"
import { Label } from "@repo/ui/components/label"

export function Pattern(): JSX.Element {
  return (
    <Field className="w-full max-w-xs" data-invalid="true">
      <Label htmlFor="label-error">Email</Label>
      <Input
        id="label-error"
        type="email"
        defaultValue="invalid-email"
        aria-invalid="true"
      />
      <FieldError>Please enter a valid email address</FieldError>
    </Field>
  )
}