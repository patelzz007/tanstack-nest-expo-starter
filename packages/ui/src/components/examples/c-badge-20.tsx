import { Badge } from "@repo/ui/components/badge"
import { CheckIcon } from "lucide-react"

export function Pattern(): React.JSX.Element {
  return (
    <Badge variant="outline">
      <CheckIcon
      />
      Badge
    </Badge>
  )
}