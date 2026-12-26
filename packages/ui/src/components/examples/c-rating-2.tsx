import type { ReactElement } from "react"
import { Rating } from "@repo/ui/components/rating"

export function Pattern(): ReactElement {
  return <Rating rating={3.5} />
}