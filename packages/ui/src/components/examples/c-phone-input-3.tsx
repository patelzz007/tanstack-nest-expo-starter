import { PhoneInput } from "@repo/ui/components/phone-input";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return <PhoneInput variant="lg" placeholder="Enter phone number" defaultCountry="US" value="+12125551234" />;
}
