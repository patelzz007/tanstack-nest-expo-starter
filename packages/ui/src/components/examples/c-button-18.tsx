import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { PlusIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button variant="outline">
      <PlusIcon aria-hidden="true" />
      Add Item
    </Button>
  )
}