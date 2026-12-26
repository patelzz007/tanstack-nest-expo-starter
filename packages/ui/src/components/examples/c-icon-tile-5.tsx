import type { JSX } from "react"
import { IconTile } from "@repo/ui/components/icon-tile"
import { PackageIcon } from "lucide-react"

const sizes: ("xs" | "sm" | "default" | "lg" | "xl")[] = [
  "xs",
  "sm",
  "default",
  "lg",
  "xl",
]

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-end justify-center gap-4">
      {sizes.map((size) => (
        <IconTile key={size} variant="elevated" size={size} aria-hidden="true">
          <PackageIcon
          />
        </IconTile>
      ))}
    </div>
  )
}