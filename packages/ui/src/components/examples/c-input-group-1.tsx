import { Field } from "@repo/ui/components/field"
import {
  InputGroup,
  InputGroupInput,
} from "@repo/ui/components/input-group"

export function Pattern() {
  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupInput placeholder="Search..." />
      </InputGroup>
    </Field>
  )
}