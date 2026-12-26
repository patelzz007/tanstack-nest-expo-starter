import { Field, FieldLabel } from "@repo/ui/components/field"
import { Input } from "@repo/ui/components/input"

export function Pattern(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="pill-input">Search</FieldLabel>
      <Input
        id="pill-input"
        className="rounded-full px-4"
        placeholder="Search everything..."
      />
    </Field>
  )
}