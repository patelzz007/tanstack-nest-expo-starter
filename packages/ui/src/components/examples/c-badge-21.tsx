import { Badge } from "@repo/ui/components/badge"

import { Button } from "@repo/ui/components/button"
import { XIcon } from "lucide-react"

export function Pattern(): React.JSX.Element {
  return (
    <Badge variant="outline" className="gap-0.5">
      Badge
      <Button
        variant="ghost"
        size="icon"
        className="size-3 hover:bg-transparent"
        aria-label="Remove"
      >
        <XIcon
        />
      </Button>
    </Badge>
  )
}