import type { ReactElement } from "react"
import { Button } from "@repo/ui/components/button"
import { CloudDownloadIcon } from "lucide-react"

export function Pattern(): ReactElement {
  return (
    <Button>
      <CloudDownloadIcon aria-hidden="true" />
      Download
    </Button>
  )
}