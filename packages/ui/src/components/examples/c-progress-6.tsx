"use client"

import { useState, type ReactElement } from "react"

import { Progress } from "@repo/ui/components/progress"
import { Slider } from "@repo/ui/components/slider"

export function Pattern(): ReactElement {
  const [value, setValue] = useState(50)

  return (
    <div className="mx-auto flex w-full max-w-xs flex-col gap-6">
      <Progress value={value} />
      <Slider
        value={[value]}
        // A slider given a list reports a list: take its one thumb's value.
        onValueChange={(next: number | readonly number[]) =>
          setValue(Math.max(...[next].flat()))
        }
        min={0}
        max={100}
        step={1}
      />
    </div>
  )
}