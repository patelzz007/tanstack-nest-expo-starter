import { PhoneInput } from "@repo/ui/components/phone-input";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return <PhoneInput placeholder="Enter phone number" />;
}
