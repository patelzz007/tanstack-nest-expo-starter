import { Field, FieldLabel } from "@repo/ui/components/field"
import { Input } from "@repo/ui/components/input"

export function Pattern(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <FieldLabel htmlFor="input-demo-disabled">Email</FieldLabel>
      <Input
        id="input-demo-disabled"
        type="email"
        placeholder="Email"
        disabled
      />
    </Field>
  )
}