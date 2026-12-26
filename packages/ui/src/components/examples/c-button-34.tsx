import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { MailIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button>
      <MailIcon aria-hidden="true" />
      Login with Email
    </Button>
  )
}