import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { Spinner } from "@repo/ui/components/spinner"

export function Pattern(): ReactElement {
  return (
    <Button disabled>
      <Spinner aria-hidden="true" />
      Please wait
    </Button>
  )
}