import type { ReactElement } from "react"
import { Badge } from "@repo/ui/components/badge"

import { Button } from "@repo/ui/components/button"

export function Pattern(): ReactElement {
  return (
    <Button aria-label="Updates (new)">
      Updates
      <Badge variant="success" size="xs" aria-hidden="true">
        New
      </Badge>
    </Button>
  )
}