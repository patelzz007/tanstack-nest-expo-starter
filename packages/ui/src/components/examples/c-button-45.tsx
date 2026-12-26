import type { ReactElement } from "react"
import { Badge } from "@repo/ui/components/badge"

import { Button } from "@repo/ui/components/button"

export function Pattern(): ReactElement {
  return (
    <Button variant="outline" className="gap-2" aria-label="Messages (12)">
      Messages
      <Badge variant="destructive-outline" size="sm" aria-hidden="true">
        12
      </Badge>
    </Button>
  )
}