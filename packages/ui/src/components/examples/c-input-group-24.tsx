import type { JSX } from "react"
import { Field } from "@repo/ui/components/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group"
import { CheckIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupInput defaultValue="reui_dev" />
        <InputGroupAddon align="inline-end">
          <div className="flex size-4 items-center justify-center rounded-full bg-emerald-500">
            <CheckIcon className="size-3 text-white" />
          </div>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  )
}