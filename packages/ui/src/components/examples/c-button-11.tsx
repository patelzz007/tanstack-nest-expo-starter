import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { SearchIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button size="icon" aria-label="Search">
      <SearchIcon aria-hidden="true" />
    </Button>
  )
}