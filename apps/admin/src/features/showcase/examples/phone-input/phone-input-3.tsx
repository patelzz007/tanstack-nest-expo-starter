import { PhoneInput } from "@repo/ui/components/phone-input";
import * as React from "react";

export function PhoneInput3Example(): React.JSX.Element {
  return <PhoneInput variant="lg" placeholder="Enter phone number" defaultCountry="US" value="+12125551234" />;
}
