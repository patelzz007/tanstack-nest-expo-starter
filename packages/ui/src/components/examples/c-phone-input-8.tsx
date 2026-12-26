import type { ReactElement } from "react"
import { PhoneInput } from "@repo/ui/components/phone-input"

export function Pattern(): ReactElement {
  return (
    <PhoneInput
      readOnly
      value="+12125551234"
      placeholder="Enter phone number"
    />
  )
}