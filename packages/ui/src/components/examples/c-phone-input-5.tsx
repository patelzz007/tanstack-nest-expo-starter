import { PhoneInput } from "@repo/ui/components/phone-input";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return <PhoneInput value="+12125551234" placeholder="Enter phone number" />;
}
