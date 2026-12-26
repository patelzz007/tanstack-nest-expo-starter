import type { ReactElement } from "react"
import { Badge } from "@repo/ui/components/badge"

import { Button } from "@repo/ui/components/button"
import { BellIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button
      size="icon"
      variant="outline"
      className="relative"
      aria-label="Notifications (8)"
    >
      <BellIcon aria-hidden="true" />
      <Badge
        variant="destructive"
        size="xs"
        className="absolute -top-1 -right-1 rounded-full px-1"
        aria-hidden="true"
      >
        8
      </Badge>
    </Button>
  )
}