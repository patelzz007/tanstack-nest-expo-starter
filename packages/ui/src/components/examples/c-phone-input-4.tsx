import type { ReactElement } from "react"
import { PhoneInput } from "@repo/ui/components/phone-input"

export function Pattern(): ReactElement {
  return <PhoneInput disabled placeholder="Enter phone number" />
}