import type { ReactElement } from "react"
import { Rating } from "@repo/ui/components/rating"

export function Pattern(): ReactElement {
  return <Rating rating={4.5} showValue={true} />
}