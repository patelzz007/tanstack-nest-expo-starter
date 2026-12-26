import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { Settings2Icon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button variant="outline">
      Options
      <Settings2Icon aria-hidden="true" />
    </Button>
  )
}