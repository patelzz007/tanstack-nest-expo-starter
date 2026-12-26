import type { ReactElement } from "react"
import { PhoneInput } from "@repo/ui/components/phone-input"

export function Pattern(): ReactElement {
  return <PhoneInput placeholder="Enter phone number" />
}