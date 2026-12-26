import type { JSX } from "react"
import { Slider } from "@repo/ui/components/slider"

export function Pattern(): JSX.Element {
  return (
    <div className="flex w-full max-w-xs items-center justify-center">
      <Slider defaultValue={[10, 40, 80]} max={100} step={10} />
    </div>
  )
}