import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { XIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button size="icon-xs" variant="outline" aria-label="Close">
      <XIcon aria-hidden="true" />
    </Button>
  )
}