import type { JSX } from "react"
import { Field } from "@repo/ui/components/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group"
import { MicIcon, RadioIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupAddon>
          <MicIcon
          />
        </InputGroupAddon>
        <InputGroupInput placeholder="Listening..." />
        <InputGroupAddon align="inline-end">
          <RadioIcon className="text-destructive animate-pulse" />
        </InputGroupAddon>
      </InputGroup>
    </Field>
  )
}