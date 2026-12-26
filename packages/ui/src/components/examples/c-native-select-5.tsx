import type { JSX } from "react"
import {
  NativeSelect,
  NativeSelectOption,
} from "@repo/ui/components/native-select"

export function Pattern(): JSX.Element {
  return (
    <NativeSelect disabled className="w-full max-w-xs">
      <NativeSelectOption value="">Disabled Select</NativeSelectOption>
      <NativeSelectOption value="1">Option 1</NativeSelectOption>
    </NativeSelect>
  )
}