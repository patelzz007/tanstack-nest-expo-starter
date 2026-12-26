import type { JSX } from "react"
import { IconTile } from "@repo/ui/components/icon-tile"
import { LayoutDashboardIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconTile variant="frame" aria-hidden="true">
        <LayoutDashboardIcon
        />
      </IconTile>
    </div>
  )
}