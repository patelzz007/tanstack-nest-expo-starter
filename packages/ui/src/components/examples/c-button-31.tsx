import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { SendIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button size="lg">
      Send Message
      <SendIcon aria-hidden="true" />
    </Button>
  )
}