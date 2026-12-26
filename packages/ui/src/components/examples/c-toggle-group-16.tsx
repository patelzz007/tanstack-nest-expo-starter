import type { JSX } from "react"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@repo/ui/components/toggle-group"

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <ToggleGroup defaultValue={["monthly"]} variant="outline" size="lg">
        <ToggleGroupItem value="monthly">Monthly</ToggleGroupItem>
        <ToggleGroupItem value="yearly" className="gap-2">
          Yearly
          <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-xs font-medium">
            Save 20%
          </span>
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}