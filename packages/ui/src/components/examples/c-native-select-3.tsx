import type { JSX } from "react"
import {
  NativeSelect,
  NativeSelectOption,
} from "@repo/ui/components/native-select"

export function Pattern(): JSX.Element {
  return (
    <NativeSelect size="sm" className="w-full max-w-xs">
      <NativeSelectOption value="">Small Select</NativeSelectOption>
      <NativeSelectOption value="1">Option 1</NativeSelectOption>
      <NativeSelectOption value="2">Option 2</NativeSelectOption>
    </NativeSelect>
  )
}