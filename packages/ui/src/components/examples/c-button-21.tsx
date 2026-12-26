import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { LogOutIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button variant="ghost">
      Logout
      <LogOutIcon aria-hidden="true" />
    </Button>
  )
}