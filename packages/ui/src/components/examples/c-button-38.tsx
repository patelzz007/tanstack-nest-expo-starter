import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { StarIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button className="pe-0" variant="outline">
      <StarIcon aria-hidden="true" />
      Star
      <span className="text-muted-foreground before:bg-border relative ms-1 px-2 text-xs font-medium before:absolute before:inset-0 before:left-0 before:w-px">
        589
      </span>
    </Button>
  )
}