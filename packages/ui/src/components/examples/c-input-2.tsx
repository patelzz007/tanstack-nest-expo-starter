import { Field, FieldLabel } from "@repo/ui/components/field"
import { Input } from "@repo/ui/components/input"

export function Pattern(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="input-demo-email">Email</FieldLabel>
      <Input
        id="input-demo-email"
        type="email"
        placeholder="name@example.com"
      />
    </Field>
  )
}