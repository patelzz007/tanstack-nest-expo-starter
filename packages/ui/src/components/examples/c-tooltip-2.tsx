import type { ComponentProps, JSX } from "react"
import { Button } from "@repo/ui/components/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/tooltip"

const sides: NonNullable<
  ComponentProps<typeof TooltipContent>["side"]
>[] = [
  "inline-start",
  "left",
  "top",
  "bottom",
  "right",
  "inline-end",
]

export function Pattern(): JSX.Element {
  return (
    <div className="grid max-w-xs grid-cols-3 gap-2">
      {sides.map((side) => (
        <Tooltip key={side}>
          <TooltipTrigger
            render={<Button variant="outline" className="w-full" />}
          >
            {side.replace("-", " ").charAt(0).toUpperCase() +
              side.replace("-", " ").slice(1)}
          </TooltipTrigger>
          <TooltipContent side={side}>
            <p className="text-sm">Add to library</p>
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}