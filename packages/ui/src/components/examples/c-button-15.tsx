import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"

export function Pattern(): ReactElement {
  return <Button aria-invalid="true">Invalid State</Button>
}