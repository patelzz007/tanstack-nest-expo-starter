import type { JSX } from "react"
import { IconTile } from "@repo/ui/components/icon-tile"
import { PackageIcon } from "lucide-react"

const variants: ("outline" | "elevated" | "soft" | "solid" | "frame")[] = [
  "outline",
  "elevated",
  "soft",
  "solid",
  "frame",
]

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center gap-4">
      {variants.map((variant) => (
        <IconTile key={variant} variant={variant} aria-hidden="true">
          <PackageIcon
          />
        </IconTile>
      ))}
    </div>
  )
}