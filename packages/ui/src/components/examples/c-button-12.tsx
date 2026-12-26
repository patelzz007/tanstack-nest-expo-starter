import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { ArrowRightIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button>
      Get Started
      <ArrowRightIcon aria-hidden="true" />
    </Button>
  )
}