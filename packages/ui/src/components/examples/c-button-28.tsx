import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { HelpCircleIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button variant="link">
      <HelpCircleIcon aria-hidden="true" />
      Help Center
    </Button>
  )
}