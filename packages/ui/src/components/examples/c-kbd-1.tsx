import type { JSX } from "react"
import { Kbd } from "@repo/ui/components/kbd"

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center gap-2">
      <Kbd>Ctrl</Kbd>
      <Kbd>⌘K</Kbd>
      <Kbd>Ctrl + B</Kbd>
    </div>
  )
}