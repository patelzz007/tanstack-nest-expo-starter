import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { PlayIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button size="icon-lg" aria-label="Play">
      <PlayIcon aria-hidden="true" />
    </Button>
  )
}