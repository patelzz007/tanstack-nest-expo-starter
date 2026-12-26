import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"

export function Pattern(): ReactElement {
  return (
    <Button variant="ghost" aria-invalid="true">
      Invalid Ghost
    </Button>
  )
}