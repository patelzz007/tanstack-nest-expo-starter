import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { Trash2Icon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button variant="destructive">
      <Trash2Icon aria-hidden="true" />
      Delete Account
    </Button>
  )
}