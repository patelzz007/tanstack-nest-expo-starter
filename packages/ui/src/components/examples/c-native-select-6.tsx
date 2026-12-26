import type { JSX } from "react"
import {
  NativeSelect,
  NativeSelectOption,
} from "@repo/ui/components/native-select"

export function Pattern(): JSX.Element {
  return (
    <NativeSelect aria-invalid="true" className="w-full max-w-xs">
      <NativeSelectOption value="">Invalid Select</NativeSelectOption>
      <NativeSelectOption value="1">Option 1</NativeSelectOption>
    </NativeSelect>
  )
}