import type { JSX } from "react"
import { Checkbox } from "@repo/ui/components/checkbox"
import { Field, FieldLabel } from "@repo/ui/components/field"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/tooltip"
import { HelpCircleIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <Field orientation="horizontal" className="w-auto">
      <Checkbox id="tooltip-checkbox" />
      <div className="flex items-center gap-1.5">
        <FieldLabel htmlFor="tooltip-checkbox">
          Enable advanced analytics
        </FieldLabel>
        <Tooltip>
          <TooltipTrigger
            className="text-muted-foreground"
            aria-label="More information"
          >
            <HelpCircleIcon aria-hidden="true" className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent side="right">
            Advanced analytics provides deeper insights into user behavior and
            system performance.
          </TooltipContent>
        </Tooltip>
      </div>
    </Field>
  )
}