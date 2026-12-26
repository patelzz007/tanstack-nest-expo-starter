import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"

export function Pattern(): ReactElement {
  return (
    <Button variant="outline" aria-invalid="true">
      Invalid Outline
    </Button>
  )
}