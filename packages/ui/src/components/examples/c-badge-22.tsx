import { Badge } from "@repo/ui/components/badge"

export function Pattern(): React.JSX.Element {
  return (
    <Badge variant="info-light">
      <span className="ms-0.25 size-1.25 rounded-full! bg-[currentColor]" />{" "}
      Badge
    </Badge>
  )
}