import type { JSX } from "react"
import { IconTile } from "@repo/ui/components/icon-tile"
import { FolderIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconTile aria-hidden="true">
        <FolderIcon
        />
      </IconTile>
    </div>
  )
}