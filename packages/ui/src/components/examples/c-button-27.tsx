import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"

export function Pattern(): ReactElement {
  return (
    <Button render={<a href="/" />} nativeButton={false}>
      Back to Home
    </Button>
  )
}