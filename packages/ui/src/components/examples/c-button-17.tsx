import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { ExternalLinkIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button variant="secondary">
      Open Project
      <ExternalLinkIcon aria-hidden="true" />
    </Button>
  )
}