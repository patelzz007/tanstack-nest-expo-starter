import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { CircleAlertIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button variant="destructive">
      Confirm Removal
      <CircleAlertIcon aria-hidden="true" />
    </Button>
  )
}