import type { ReactElement } from "react"
import { PhoneInput } from "@repo/ui/components/phone-input"

export function Pattern(): ReactElement {
  return <PhoneInput aria-invalid="true" placeholder="Enter phone number" />
}