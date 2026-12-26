import type { ReactElement } from "react"
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@repo/ui/components/progress"

export function Pattern(): ReactElement {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Progress value={56}>
        <ProgressLabel>Upload progress</ProgressLabel>
        <ProgressValue />
      </Progress>
    </div>
  )
}