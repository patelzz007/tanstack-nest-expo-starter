import { useState, type JSX } from "react"

import { Label } from "@repo/ui/components/label"
import { Slider } from "@repo/ui/components/slider"

const emojis = ["😡", "🙁", "😐", "🙂", "😍"]
const labels = ["Awful", "Poor", "Okay", "Good", "Amazing"]

export function Pattern(): JSX.Element {
  const [value, setValue] = useState(3)

  return (
    <div className="mx-auto grid w-full max-w-sm gap-3">
      <Label className="text-sm font-medium">Rate your experience</Label>
      <div className="flex items-center gap-3">
        <Slider
          value={[value]}
          onValueChange={(val) => {
          for (const next of [val].flat()) setValue(next)
        }}
          min={1}
          max={5}
          step={1}
        />
        <span className="text-2xl" aria-hidden="true">
          {emojis[value - 1]}
        </span>
      </div>
      <span className="text-muted-foreground text-center text-xs font-medium">
        {labels[value - 1]}
      </span>
    </div>
  )
}