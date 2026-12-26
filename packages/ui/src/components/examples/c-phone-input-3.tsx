import type { ReactElement } from "react"
import { PhoneInput } from "@repo/ui/components/phone-input"

export function Pattern(): ReactElement {
  return (
    <PhoneInput
      variant="lg"
      placeholder="Enter phone number"
      defaultCountry="US"
      value="+12125551234"
    />
  )
}