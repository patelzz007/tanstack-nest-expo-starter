import type { JSX } from "react"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@repo/ui/components/toggle-group"
import { ListIcon, LayoutGridIcon, Columns2Icon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <ToggleGroup defaultValue={["list"]} variant="outline">
        <ToggleGroupItem value="list" aria-label="List view">
          <ListIcon
          />
        </ToggleGroupItem>
        <ToggleGroupItem value="grid" aria-label="Grid view">
          <LayoutGridIcon
          />
        </ToggleGroupItem>
        <ToggleGroupItem value="kanban" aria-label="Kanban view">
          <Columns2Icon
          />
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}