import { PhoneInput } from "@repo/ui/components/phone-input";
import * as React from "react";

export function PhoneInput2Example(): React.JSX.Element {
  return <PhoneInput variant="sm" placeholder="Enter phone number" defaultCountry="NL" value="+31612345678" />;
}
