import { useState, type JSX } from "react"

import { Field } from "@repo/ui/components/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group"
import { LockIcon, EyeOffIcon, EyeIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  const [showPassword, setShowPassword] = useState(false)

  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupAddon>
          <LockIcon className="text-muted-foreground size-4" />
        </InputGroupAddon>
        <InputGroupInput
          type={showPassword ? "text" : "password"}
          placeholder="Enter password"
        />
        <InputGroupButton
          variant="ghost"
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? "Hide password" : "Show password"}
        >
          {showPassword ? (
            <EyeOffIcon className="text-muted-foreground size-4" />
          ) : (
            <EyeIcon className="text-muted-foreground size-4" />
          )}
        </InputGroupButton>
      </InputGroup>
    </Field>
  )
}