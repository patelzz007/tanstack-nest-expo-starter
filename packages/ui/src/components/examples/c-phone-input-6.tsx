import { PhoneInput } from "@repo/ui/components/phone-input";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return <PhoneInput aria-invalid="true" placeholder="Enter phone number" />;
}
