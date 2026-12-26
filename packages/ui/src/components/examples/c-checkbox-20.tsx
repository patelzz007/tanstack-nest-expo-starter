import type { JSX } from "react"
import { Checkbox } from "@repo/ui/components/checkbox"
import { Field, FieldLabel } from "@repo/ui/components/field"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/tooltip"
import { LockIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <Field orientation="horizontal" data-disabled className="w-auto">
      <Checkbox id="locked-checkbox" disabled />
      <div className="flex items-center gap-1.5">
        <FieldLabel htmlFor="locked-checkbox">
          Require single sign-on
        </FieldLabel>
        {/* Outside the label, so the reason stays readable and focusable while the box is disabled. */}
        <Tooltip>
          <TooltipTrigger
            className="text-muted-foreground"
            aria-label="Why this is unavailable"
          >
            <LockIcon aria-hidden="true" className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent side="right">
            Available on the Business plan. Ask a workspace owner to upgrade.
          </TooltipContent>
        </Tooltip>
      </div>
    </Field>
  )
}