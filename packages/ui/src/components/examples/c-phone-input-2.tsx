import { PhoneInput } from "@repo/ui/components/phone-input";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return <PhoneInput variant="sm" placeholder="Enter phone number" defaultCountry="NL" value="+31612345678" />;
}
